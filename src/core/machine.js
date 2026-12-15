// The ATM session as a pure state machine: step(state, event) -> { state, effects }.
// No timers, crypto or 3D calls happen here; they are returned as effect descriptions and
// run by the controller, which feeds results back in as events. That keeps every
// transition deterministic and unit-testable.
//
// Every screen change bumps `seq`. Timer events carry the seq they were scheduled for and
// are dropped if the session has moved on, so a late timeout can never yank the user to an
// unrelated screen.

import { DEFAULT_CARD_ID } from './cards.js';
import { DEFAULT_CURRENCY, getCurrency, isSupportedCurrency, toMinorUnits } from './currencies.js';
import { DEFAULT_LANGUAGE, isSupportedLanguage } from './i18n.js';

export const S = Object.freeze({
  IDLE: 'IDLE',
  OUT_OF_SERVICE: 'OUT_OF_SERVICE',
  READING: 'READING',
  CARD_READ_ERROR: 'CARD_READ_ERROR',
  CARD_BLOCKED: 'CARD_BLOCKED',
  LANGUAGE: 'LANGUAGE',
  PIN: 'PIN',
  VERIFYING: 'VERIFYING',
  BIOMETRIC_SIM: 'BIOMETRIC_SIM',
  PIN_ERROR: 'PIN_ERROR',
  RETAINED: 'RETAINED',
  ACCOUNT: 'ACCOUNT',
  MENU: 'MENU',
  MORE_MENU: 'MORE_MENU',
  CURRENCY: 'CURRENCY',
  BALANCE: 'BALANCE',
  STATEMENT: 'STATEMENT',
  AMOUNT: 'AMOUNT',
  OTHER: 'OTHER',
  CONFIRM: 'CONFIRM',
  CARDLESS_AMOUNT: 'CARDLESS_AMOUNT',
  CARDLESS_OTHER: 'CARDLESS_OTHER',
  CARDLESS_QR: 'CARDLESS_QR',
  DEPOSIT: 'DEPOSIT',
  DEPOSIT_OTHER: 'DEPOSIT_OTHER',
  DEPOSIT_CONFIRM: 'DEPOSIT_CONFIRM',
  DEPOSITING: 'DEPOSITING',
  DEPOSIT_COMPLETE: 'DEPOSIT_COMPLETE',
  AUTHORIZING: 'AUTHORIZING',
  DECLINED: 'DECLINED',
  RETURN_CARD: 'RETURN_CARD',
  DISPENSING: 'DISPENSING',
  TAKE_CASH: 'TAKE_CASH',
  CASH_RETRACTED: 'CASH_RETRACTED',
  PRINTING: 'PRINTING',
  NEW_PIN: 'NEW_PIN',
  CONFIRM_PIN: 'CONFIRM_PIN',
  PIN_CHANGED: 'PIN_CHANGED',
  TIMEOUT_WARNING: 'TIMEOUT_WARNING',
  EJECT: 'EJECT',
  TAKE_CARD: 'TAKE_CARD',
  CARD_FORGOTTEN: 'CARD_FORGOTTEN',
  GOODBYE: 'GOODBYE',
});

export const TIMING = Object.freeze({
  read: 1400,
  blockedNotice: 3500,
  pinError: 5000,
  retained: 6000,
  declined: 10000,
  takeCard: 20000,
  count: 1800,
  takeCash: 25000,
  retracted: 5000,
  print: 1600,
  goodbye: 3500,
  eject: 1200,
  pinChanged: 2500,
  timeoutWarning: 10000,
  forgotten: 5000,
});

export const PIN_LENGTH = 4;
export const MAX_WITHDRAWAL_DOLLARS = 1000;
export const FAST_CASH_CENTS = 10_000;
export const PRESET_IDS = ['a20', 'a50', 'a100', 'a200', 'a500'];

// Screens where a customer is expected to act; idling on these triggers the timeout prompt.
export const INTERACTIVE = new Set([
  S.CARD_READ_ERROR,
  S.LANGUAGE,
  S.PIN,
  S.BIOMETRIC_SIM,
  S.ACCOUNT,
  S.MENU,
  S.MORE_MENU,
  S.CURRENCY,
  S.BALANCE,
  S.STATEMENT,
  S.AMOUNT,
  S.OTHER,
  S.CONFIRM,
  S.CARDLESS_AMOUNT,
  S.CARDLESS_OTHER,
  S.DEPOSIT,
  S.DEPOSIT_OTHER,
  S.DEPOSIT_CONFIRM,
  S.DEPOSIT_COMPLETE,
  S.DECLINED,
  S.NEW_PIN,
  S.CONFIRM_PIN,
  S.PIN_ERROR,
]);

// Screens where changing currency is unsafe because an amount is already committed or in-flight.
export const CURRENCY_LOCKED = new Set([
  S.CONFIRM,
  S.CARDLESS_QR,
  S.AUTHORIZING,
  S.RETURN_CARD,
  S.DISPENSING,
  S.TAKE_CASH,
  S.CASH_RETRACTED,
  S.DEPOSIT_CONFIRM,
  S.DEPOSITING,
  S.PRINTING,
]);

const SESSION_DEFAULTS = {
  method: null,
  pinLength: 0,
  entry: '',
  account: null,
  amountCents: 0,
  receipt: false,
  remaining: 3,
  error: null,
  reason: null,
  returnTo: null,
  currencyPage: 0,
  retractionRef: null,
  timeExtended: false,
  busy: false,
  data: null,
};

export function stageForScreen(screen) {
  if (screen === S.IDLE || screen === S.OUT_OF_SERVICE) return -1;
  if (screen === S.READING || screen === S.CARD_READ_ERROR || screen === S.CARD_BLOCKED || screen === S.LANGUAGE) return 0;
  if (screen === S.PIN || screen === S.VERIFYING || screen === S.PIN_ERROR || screen === S.BIOMETRIC_SIM || screen === S.RETAINED) return 1;
  if (
    screen === S.ACCOUNT ||
    screen === S.MENU ||
    screen === S.MORE_MENU ||
    screen === S.CURRENCY ||
    screen === S.BALANCE ||
    screen === S.STATEMENT ||
    screen === S.AMOUNT ||
    screen === S.OTHER ||
    screen === S.DEPOSIT ||
    screen === S.DEPOSIT_OTHER ||
    screen === S.CARDLESS_AMOUNT ||
    screen === S.CARDLESS_OTHER ||
    screen === S.NEW_PIN ||
    screen === S.CONFIRM_PIN
  ) {
    return 2;
  }
  if (
    screen === S.CONFIRM ||
    screen === S.DEPOSIT_CONFIRM ||
    screen === S.CARDLESS_QR ||
    screen === S.AUTHORIZING ||
    screen === S.DEPOSITING ||
    screen === S.RETURN_CARD ||
    screen === S.DISPENSING ||
    screen === S.TAKE_CASH
  ) {
    return 3;
  }
  return 4;
}

export function initialState({ lang = DEFAULT_LANGUAGE, currency = DEFAULT_CURRENCY, cardId = DEFAULT_CARD_ID } = {}) {
  return {
    screen: S.IDLE,
    seq: 0,
    tamper: false,
    receiptPending: false,
    lang: isSupportedLanguage(lang) ? lang : DEFAULT_LANGUAGE,
    currency: isSupportedCurrency(currency) ? currency : DEFAULT_CURRENCY,
    cardId: cardId || DEFAULT_CARD_ID,
    ...SESSION_DEFAULTS,
  };
}

const enter = (s, screen, patch = {}) => ({ ...s, ...patch, screen, seq: s.seq + 1 });
const timer = (s, ms) => ({ type: 'timer', ms, seq: s.seq });
const hw = (cmd) => ({ type: 'hw', cmd });
const audit = (kind, detail = '') => ({ type: 'audit', kind, detail });
const pad = (op, digit) => ({ type: 'pinpad', op, digit });
const out = (state, ...effects) => ({ state, effects: effects.flat().filter(Boolean) });
const same = (s) => ({ state: s, effects: [] });
const isDigit = (k) => typeof k === 'string' && /^\d$/.test(k);

function presetMinorAmount(currency, optionId) {
  const idx = PRESET_IDS.indexOf(optionId);
  if (idx === -1) return null;
  const cur = getCurrency(currency);
  const major = cur.presets[idx];
  return major != null ? toMinorUnits(major, cur.code) : null;
}

function fastCashMinor(currency) {
  const cur = getCurrency(currency);
  return toMinorUnits(cur.fastCashMajor, cur.code);
}

function toIdle(s) {
  // Preserve user preferences (lang, currency, cardId) across sessions.
  const next = enter(s, s.tamper ? S.OUT_OF_SERVICE : S.IDLE, SESSION_DEFAULTS);
  return out(next, hw('idle'));
}

function endSession(s, why = 'customer') {
  const base = [pad('clearAll'), audit('SESSION_END', why)];
  if (s.method === 'chip') {
    const next = enter(s, S.EJECT);
    return out(next, base, hw('ejectCard'), timer(next, TIMING.eject));
  }
  const next = enter(s, S.GOODBYE);
  return out(next, base, timer(next, TIMING.goodbye));
}

// Typing into the PIN pad: the digits go to the EPP effect, the state only counts them.
function pinKeys(s, key) {
  if (isDigit(key)) {
    if (s.pinLength >= PIN_LENGTH) return same(s);
    return out({ ...s, pinLength: s.pinLength + 1, error: null }, pad('press', key));
  }
  if (key === 'clear') {
    if (!s.pinLength) return same(s);
    return out({ ...s, pinLength: s.pinLength - 1 }, pad('backspace'));
  }
  return null;
}

function handleMenuOption(s, opt) {
  switch (opt) {
    case 'withdraw':
      return same(enter(s, S.AMOUNT, { error: null }));
    case 'deposit':
      return same(enter(s, S.DEPOSIT, { error: null }));
    case 'fast':
      return same(enter(s, S.CONFIRM, { amountCents: fastCashMinor(s.currency) }));
    case 'balance':
      return out(enter(s, S.BALANCE, { data: null }), { type: 'fetch', what: 'balance' });
    case 'statement':
      return out(enter(s, S.STATEMENT, { data: null }), { type: 'fetch', what: 'statement' });
    case 'more':
      return same(enter(s, S.MORE_MENU));
    case 'currency':
      return same(enter(s, S.CURRENCY, { currencyPage: 0 }));
    case 'switchAccount':
      return same(enter(s, S.ACCOUNT));
    case 'changePin':
      return out(enter(s, S.NEW_PIN, { pinLength: 0, error: null }), pad('clearAll'));
    case 'menu':
      return same(enter(s, S.MENU));
    case 'exit':
      return endSession(s);
    default:
      return same(s);
  }
}

export function step(s, event) {
  // Events that apply regardless of screen.
  switch (event.type) {
    case 'TIMER':
      if (event.seq !== s.seq) return same(s);
      break;
    case 'SET_LANGUAGE': {
      if (!isSupportedLanguage(event.lang) || event.lang === s.lang) return same(s);
      return same({ ...s, lang: event.lang });
    }
    case 'SET_CURRENCY': {
      if (!isSupportedCurrency(event.currency) || event.currency === s.currency) return same(s);
      if (CURRENCY_LOCKED.has(s.screen)) return same(s);
      const next = { ...s, currency: event.currency, entry: '', error: null };
      if (s.screen === S.BALANCE) {
        return out({ ...next, data: null }, audit('CURRENCY_SELECTED', event.currency), { type: 'fetch', what: 'balance' });
      }
      if (s.screen === S.STATEMENT) {
        return out({ ...next, data: null }, audit('CURRENCY_SELECTED', event.currency), { type: 'fetch', what: 'statement' });
      }
      return out(next, audit('CURRENCY_SELECTED', event.currency));
    }
    case 'SET_CARD': {
      if (s.screen !== S.IDLE && s.screen !== S.OUT_OF_SERVICE) return same(s);
      if (!event.cardId || event.cardId === s.cardId) return same(s);
      return same({ ...s, cardId: event.cardId });
    }
    case 'SET_TAMPER': {
      const next = { ...s, tamper: event.on };
      if (event.on && s.screen === S.IDLE) {
        const oos = enter(next, S.OUT_OF_SERVICE);
        return out(oos, audit('TAMPER_DETECTED', 'Foreign device on card reader'), hw('alarm'));
      }
      if (!event.on && s.screen === S.OUT_OF_SERVICE) {
        return out(enter(next, S.IDLE), audit('TAMPER_CLEARED', 'Card reader inspected'), hw('idle'));
      }
      return same(next);
    }
    case 'RECEIPT_TAKEN':
      if (!s.receiptPending) return same(s);
      return out({ ...s, receiptPending: false }, hw('takeReceipt'));
    case 'INACTIVITY':
      if (!INTERACTIVE.has(s.screen) || s.busy) return same(s);
      {
        const next = enter(s, S.TIMEOUT_WARNING, { returnTo: s.screen });
        return out(next, timer(next, TIMING.timeoutWarning));
      }
    case 'RESET':
      return out(
        {
          ...initialState({ lang: s.lang, currency: s.currency, cardId: s.cardId }),
          tamper: s.tamper,
          seq: s.seq + 1,
          screen: s.tamper ? S.OUT_OF_SERVICE : S.IDLE,
        },
        pad('clearAll'),
        hw('idle'),
      );
    default:
      break;
  }

  const { type } = event;
  const key = event.key;
  const opt = event.id;

  switch (s.screen) {
    case S.IDLE:
      if (type === 'CARD_INSERT') {
        if (s.tamper) return out(enter(s, S.OUT_OF_SERVICE), audit('TAMPER_BLOCKED', 'Card refused'), hw('alarm'));
        const next = enter(s, S.READING, { method: event.method, busy: true });
        return out(
          next,
          hw(event.method === 'nfc' ? 'tapCard' : 'insertCard'),
          audit('CARD_PRESENTED', `${event.method === 'nfc' ? 'Contactless tap' : 'Chip inserted'} (${s.cardId})`),
          timer(next, TIMING.read),
        );
      }
      if (type === 'START_CARDLESS') {
        if (s.tamper) return out(enter(s, S.OUT_OF_SERVICE), audit('TAMPER_BLOCKED', 'Cardless refused'), hw('alarm'));
        const next = enter(s, S.CARDLESS_AMOUNT, { method: 'qr', account: 'CHECKING', error: null });
        return out(next, audit('CARDLESS_STARTED', s.currency));
      }
      return same(s);

    case S.OUT_OF_SERVICE:
      return same(s);

    case S.READING:
      if (type === 'TIMER') return out(s, { type: 'checkCard' });
      if (type === 'CARD_STATUS') {
        if (event.status === 'blocked') {
          const next = enter(s, S.CARD_BLOCKED, { busy: false, remaining: 0 });
          return out(next, audit('CARD_BLOCKED', 'Issuer reports card blocked'), timer(next, TIMING.blockedNotice));
        }
        if (event.status === 'read_error') {
          const next = enter(s, S.CARD_READ_ERROR, { busy: false });
          return out(next, audit('CARD_READ_ERROR', 'Card chip or contactless read failed'));
        }
        return same(enter(s, S.LANGUAGE, { busy: false }));
      }
      return same(s);

    case S.CARD_READ_ERROR:
      if ((type === 'OPTION' && opt === 'retry') || (type === 'KEY' && key === 'enter')) {
        const next = enter(s, S.READING, { busy: true });
        return out(next, audit('CARD_READ_RETRY', s.cardId), timer(next, TIMING.read));
      }
      if ((type === 'OPTION' && opt === 'cancel') || (type === 'KEY' && key === 'cancel')) {
        return endSession(s, 'card read error');
      }
      return same(s);

    case S.CARD_BLOCKED:
      if (type === 'TIMER') return endSession(s, 'card blocked');
      return same(s);

    case S.LANGUAGE:
      if (type === 'OPTION' && isSupportedLanguage(opt)) {
        return out(enter(s, S.PIN, { lang: opt, pinLength: 0 }), pad('clear'));
      }
      if (type === 'KEY' && key === 'cancel') return endSession(s);
      return same(s);

    case S.PIN: {
      if (s.remaining <= 0) {
        const next = enter(s, S.RETAINED, { busy: false, remaining: 0 });
        return out(next, audit('CARD_RETAINED', 'PIN tries exhausted'), pad('clearAll'), hw('retainCard'), timer(next, TIMING.retained));
      }
      if (type === 'OPTION' && opt === 'biometric') {
        return out(enter(s, S.BIOMETRIC_SIM, { pinLength: 0, error: null }), pad('clearAll'));
      }
      if (type !== 'KEY') return same(s);
      const typed = pinKeys(s, key);
      if (typed) return typed;
      if (key === 'enter' && s.pinLength === PIN_LENGTH) {
        return out(enter(s, S.VERIFYING, { busy: true }), { type: 'verifyPin' });
      }
      if (key === 'cancel') return endSession(s);
      return same(s);
    }

    case S.BIOMETRIC_SIM: {
      if (s.remaining <= 0) {
        const next = enter(s, S.RETAINED, { busy: false, remaining: 0 });
        return out(next, audit('CARD_RETAINED', 'Session locked; biometric refused'), pad('clearAll'), hw('retainCard'), timer(next, TIMING.retained));
      }
      if (type === 'OPTION' && opt === 'bioMatch') {
        return out(
          enter(s, S.ACCOUNT, { busy: false }),
          audit('BIOMETRIC_SIM_MATCH', 'Educational local simulation (no data stored)'),
          { type: 'biometricLog', matched: true },
        );
      }
      if (type === 'OPTION' && opt === 'bioFail') {
        return out(
          enter(s, S.PIN, { pinLength: 0, error: null }),
          audit('BIOMETRIC_SIM_FALLBACK', 'Mismatch simulated; fallback to PIN'),
          { type: 'biometricLog', matched: false },
          pad('clear'),
        );
      }
      if ((type === 'OPTION' && opt === 'usePin') || (type === 'KEY' && key === 'cancel')) {
        return out(enter(s, S.PIN, { pinLength: 0, error: null }), pad('clear'));
      }
      return same(s);
    }

    case S.VERIFYING:
      if (type !== 'PIN_RESULT') return same(s);
      if (event.ok) {
        return out(enter(s, S.ACCOUNT, { busy: false, remaining: event.remaining }), audit('PIN_VERIFIED'));
      }
      if (event.blocked) {
        const next = enter(s, S.RETAINED, { busy: false, remaining: 0 });
        return out(
          next,
          audit('CARD_RETAINED', 'PIN tries exhausted'),
          pad('clearAll'),
          hw('retainCard'),
          timer(next, TIMING.retained),
        );
      }
      {
        const next = enter(s, S.PIN_ERROR, { busy: false, remaining: event.remaining, pinLength: 0 });
        return out(next, audit('PIN_REJECTED', `${event.remaining} tries left`), timer(next, TIMING.pinError));
      }

    case S.PIN_ERROR:
      if (type === 'TIMER' || (type === 'OPTION' && opt === 'retry') || (type === 'KEY' && key === 'enter')) {
        return out(enter(s, S.PIN, { pinLength: 0 }), pad('clear'));
      }
      if ((type === 'OPTION' && opt === 'cancel') || (type === 'KEY' && key === 'cancel')) return endSession(s);
      return same(s);

    case S.RETAINED:
      if (type === 'TIMER') return toIdle(s);
      return same(s);

    case S.ACCOUNT:
      if (type === 'OPTION' && (opt === 'CHECKING' || opt === 'SAVINGS')) {
        return same(enter(s, S.MENU, { account: opt }));
      }
      if (type === 'KEY' && key === 'cancel') return endSession(s);
      return same(s);

    case S.MENU:
    case S.MORE_MENU:
      if (type === 'QUICK_WITHDRAW' && Number.isInteger(event.amountCents) && event.amountCents > 0) {
        return same(enter(s, S.CONFIRM, { amountCents: event.amountCents }));
      }
      if (type === 'KEY' && key === 'cancel') {
        return s.screen === S.MORE_MENU ? same(enter(s, S.MENU)) : endSession(s);
      }
      if (type !== 'OPTION') return same(s);
      return handleMenuOption(s, opt);

    case S.CURRENCY:
      if (type === 'KEY' && key === 'cancel') return same(enter(s, S.MORE_MENU));
      if (type !== 'OPTION') return same(s);
      if (opt === 'back') return same(enter(s, S.MORE_MENU));
      if (opt === 'nextPage') return same({ ...s, currencyPage: Math.min(2, s.currencyPage + 1) });
      if (opt === 'prevPage') return same({ ...s, currencyPage: Math.max(0, s.currencyPage - 1) });
      if (isSupportedCurrency(opt)) {
        return out(enter(s, S.MENU, { currency: opt, currencyPage: 0 }), audit('CURRENCY_SELECTED', opt));
      }
      return same(s);

    case S.BALANCE:
    case S.STATEMENT:
      if (type === 'DATA') return same({ ...s, data: event.data });
      if ((type === 'OPTION' && opt === 'menu') || (type === 'KEY' && key === 'cancel')) return same(enter(s, S.MENU));
      if (type === 'OPTION' && opt === 'exit') return endSession(s);
      return same(s);

    case S.AMOUNT: {
      const preset = type === 'OPTION' ? presetMinorAmount(s.currency, opt) : null;
      if (preset !== null) return same(enter(s, S.CONFIRM, { amountCents: preset }));
      if (type === 'OPTION' && opt === 'other') return same(enter(s, S.OTHER, { entry: '', error: null }));
      if (type === 'KEY' && key === 'cancel') return same(enter(s, S.MENU));
      return same(s);
    }

    case S.OTHER: {
      if (type !== 'KEY') return same(s);
      const cur = getCurrency(s.currency);
      const maxDigits = String(cur.dailyLimitMajor).length;
      if (isDigit(key)) {
        if (s.entry.length >= maxDigits || (s.entry === '' && key === '0')) return same(s);
        return same({ ...s, entry: s.entry + key, error: null });
      }
      if (key === 'clear') return same({ ...s, entry: s.entry.slice(0, -1) });
      if (key === 'cancel') return same(enter(s, S.AMOUNT));
      if (key === 'enter') {
        const major = Number(s.entry);
        if (!major || major % cur.step !== 0 || major > cur.dailyLimitMajor) {
          return same({ ...s, error: 'amountRules', entry: '' });
        }
        return same(enter(s, S.CONFIRM, { amountCents: toMinorUnits(major, cur.code) }));
      }
      return same(s);
    }

    case S.CONFIRM:
      if ((type === 'OPTION' && (opt === 'receipt' || opt === 'noReceipt')) || (type === 'KEY' && key === 'enter')) {
        const receipt = opt === 'receipt';
        return out(enter(s, S.AUTHORIZING, { receipt, busy: true }), { type: 'authorize' });
      }
      if ((type === 'OPTION' && opt === 'back') || (type === 'KEY' && key === 'cancel')) return same(enter(s, S.AMOUNT));
      return same(s);

    case S.CARDLESS_AMOUNT: {
      const preset = type === 'OPTION' ? presetMinorAmount(s.currency, opt) : null;
      if (preset !== null) {
        return out(enter(s, S.CARDLESS_QR, { amountCents: preset, data: null }), { type: 'createCardless' });
      }
      if (type === 'OPTION' && opt === 'other') return same(enter(s, S.CARDLESS_OTHER, { entry: '', error: null }));
      if (type === 'KEY' && key === 'cancel') return toIdle(s);
      return same(s);
    }

    case S.CARDLESS_OTHER: {
      if (type !== 'KEY') return same(s);
      const cur = getCurrency(s.currency);
      const maxDigits = String(cur.dailyLimitMajor).length;
      if (isDigit(key)) {
        if (s.entry.length >= maxDigits || (s.entry === '' && key === '0')) return same(s);
        return same({ ...s, entry: s.entry + key, error: null });
      }
      if (key === 'clear') return same({ ...s, entry: s.entry.slice(0, -1) });
      if (key === 'cancel') return same(enter(s, S.CARDLESS_AMOUNT));
      if (key === 'enter') {
        const major = Number(s.entry);
        if (!major || major % cur.step !== 0 || major > cur.dailyLimitMajor) {
          return same({ ...s, error: 'amountRules', entry: '' });
        }
        return out(enter(s, S.CARDLESS_QR, { amountCents: toMinorUnits(major, cur.code), data: null }), {
          type: 'createCardless',
        });
      }
      return same(s);
    }

    case S.CARDLESS_QR:
      if (type === 'CARDLESS_READY') return same({ ...s, data: event.challenge });
      if (type === 'CARDLESS_APPROVED') {
        return out(enter(s, S.AUTHORIZING, { receipt: Boolean(event.receipt), busy: true }), {
          type: 'authorizeCardless',
          tokenId: event.tokenId,
        });
      }
      if (type === 'CARDLESS_EXPIRED') {
        const next = enter(s, S.DECLINED, { busy: false, reason: 'TOKEN_EXPIRED', data: null });
        return out(next, audit('CARDLESS_EXPIRED', s.currency), timer(next, TIMING.declined));
      }
      if ((type === 'OPTION' && opt === 'cancel') || (type === 'KEY' && key === 'cancel')) {
        return out(toIdle(s).state, hw('idle'), { type: 'cancelCardless' }, audit('CARDLESS_CANCELLED'));
      }
      return same(s);

    case S.DEPOSIT: {
      const preset = type === 'OPTION' ? presetMinorAmount(s.currency, opt) : null;
      if (preset !== null) return same(enter(s, S.DEPOSIT_CONFIRM, { amountCents: preset }));
      if (type === 'OPTION' && opt === 'other') return same(enter(s, S.DEPOSIT_OTHER, { entry: '', error: null }));
      if (type === 'KEY' && key === 'cancel') return same(enter(s, S.MENU));
      return same(s);
    }

    case S.DEPOSIT_OTHER: {
      if (type !== 'KEY') return same(s);
      const cur = getCurrency(s.currency);
      const maxDigits = String(cur.maxDepositMajor).length;
      if (isDigit(key)) {
        if (s.entry.length >= maxDigits || (s.entry === '' && key === '0')) return same(s);
        return same({ ...s, entry: s.entry + key, error: null });
      }
      if (key === 'clear') return same({ ...s, entry: s.entry.slice(0, -1) });
      if (key === 'cancel') return same(enter(s, S.DEPOSIT));
      if (key === 'enter') {
        const major = Number(s.entry);
        if (!major || major % cur.step !== 0 || major > cur.maxDepositMajor) {
          return same({ ...s, error: 'depositRules', entry: '' });
        }
        return same(enter(s, S.DEPOSIT_CONFIRM, { amountCents: toMinorUnits(major, cur.code) }));
      }
      return same(s);
    }

    case S.DEPOSIT_CONFIRM:
      if ((type === 'OPTION' && (opt === 'receipt' || opt === 'noReceipt')) || (type === 'KEY' && key === 'enter')) {
        const receipt = opt === 'receipt';
        return out(enter(s, S.DEPOSITING, { receipt, busy: true }), { type: 'deposit' });
      }
      if ((type === 'OPTION' && opt === 'back') || (type === 'KEY' && key === 'cancel')) return same(enter(s, S.DEPOSIT));
      return same(s);

    case S.DEPOSITING:
      if (type !== 'DEPOSIT_RESULT') return same(s);
      if (!event.approved) {
        const next = enter(s, S.DECLINED, { busy: false, reason: event.reason });
        return out(next, audit('DEPOSIT_DECLINED', `${event.reason} (${s.currency})`), timer(next, TIMING.declined));
      }
      {
        const next = enter(s, S.DEPOSIT_COMPLETE, {
          busy: false,
          receiptPending: s.receipt ? true : s.receiptPending,
          data: { balance: event.balance, currency: event.currency || s.currency },
        });
        return out(
          next,
          audit('CASH_DEPOSITED', `${s.amountCents} ${s.currency}`),
          s.receipt ? hw('printReceipt') : null,
        );
      }

    case S.DEPOSIT_COMPLETE:
      if ((type === 'OPTION' && opt === 'menu') || (type === 'KEY' && key === 'cancel')) return same(enter(s, S.MENU));
      if (type === 'OPTION' && opt === 'exit') return endSession(s);
      return same(s);

    case S.AUTHORIZING:
      if (type !== 'AUTH_RESULT') return same(s);
      if (!event.approved) {
        const next = enter(s, S.DECLINED, { busy: false, reason: event.reason });
        return out(next, audit('AUTH_DECLINED', `${event.reason} (${s.currency})`), timer(next, TIMING.declined));
      }
      if (s.method === 'chip') {
        // Card before cash: the card comes back first so it can't be left behind.
        const next = enter(s, S.RETURN_CARD, { busy: false });
        return out(
          next,
          audit('AUTH_APPROVED', `${s.amountCents} ${s.currency}`),
          hw('ejectCard'),
          timer(next, TIMING.takeCard),
        );
      }
      {
        const next = enter(s, S.DISPENSING, { busy: false });
        return out(
          next,
          audit('AUTH_APPROVED', `${s.amountCents} ${s.currency}`),
          hw('countCash'),
          timer(next, TIMING.count),
        );
      }

    case S.DECLINED:
      if (type === 'TIMER' || (type === 'OPTION' && opt === 'menu') || (type === 'KEY' && key === 'cancel')) {
        return s.method === 'qr' ? toIdle(s) : same(enter(s, S.MENU, { reason: null }));
      }
      if (type === 'OPTION' && opt === 'exit') return s.method === 'qr' ? toIdle(s) : endSession(s);
      return same(s);

    case S.RETURN_CARD:
      if (type === 'CARD_TAKEN') {
        const next = enter(s, S.DISPENSING);
        return out(next, hw('takeCard'), hw('countCash'), timer(next, TIMING.count));
      }
      if (type === 'TIMER') {
        const next = enter(s, S.CARD_FORGOTTEN);
        return out(
          next,
          hw('retainCard'),
          { type: 'reverse' },
          audit('CARD_RETAINED', 'Card not taken; hold reversed'),
          timer(next, TIMING.forgotten),
        );
      }
      return same(s);

    case S.DISPENSING:
      if (type === 'TIMER') {
        const next = enter(s, S.TAKE_CASH, { retractionRef: null });
        return out(
          next,
          hw('presentCash'),
          audit('CASH_PRESENTED', `${s.amountCents} ${s.currency}`),
          { type: 'cashPresented' },
          timer(next, TIMING.takeCash),
        );
      }
      return same(s);

    case S.TAKE_CASH:
      if (type === 'CASH_TAKEN') {
        const effects = [hw('takeCash'), { type: 'complete' }, audit('CASH_TAKEN', `${s.amountCents} ${s.currency}`)];
        if (s.receipt) {
          const next = enter(s, S.PRINTING, { receiptPending: true });
          return out(next, effects, hw('printReceipt'), timer(next, TIMING.print));
        }
        const next = enter(s, S.GOODBYE);
        return out(next, effects, audit('SESSION_END', 'withdrawal complete'), timer(next, TIMING.goodbye));
      }
      if (type === 'EXTEND_TIME' && !s.timeExtended) {
        const next = enter(s, S.TAKE_CASH, { timeExtended: true });
        return out(next, { type: 'timeExtended', extraMs: 15_000 }, timer(next, TIMING.takeCash + 15_000));
      }
      if (type === 'TIMER' || type === 'RETRACT_NOW') {
        const ref = event.ref || `RET-${String(s.seq + 1).padStart(4, '0')}`;
        const next = enter(s, S.CASH_RETRACTED, { retractionRef: ref });
        return out(
          next,
          hw('retractCash'),
          { type: 'reverse' },
          audit('CASH_RETRACTED', `Not taken; hold reversed (${ref})`),
          timer(next, TIMING.retracted),
        );
      }
      return same(s);

    case S.CASH_RETRACTED: {
      if (type !== 'TIMER') return same(s);
      const next = enter(s, S.GOODBYE);
      return out(next, audit('SESSION_END', 'cash retracted'), timer(next, TIMING.goodbye));
    }

    case S.PRINTING: {
      if (type !== 'TIMER') return same(s);
      const next = enter(s, S.GOODBYE);
      return out(next, audit('SESSION_END', 'withdrawal complete'), timer(next, TIMING.goodbye));
    }

    case S.NEW_PIN:
    case S.CONFIRM_PIN: {
      if (type === 'NEW_PIN_CHECKED' && s.screen === S.NEW_PIN) {
        if (event.weak) return out({ ...s, busy: false, pinLength: 0, error: 'weakPin' }, pad('clear'));
        return out(enter(s, S.CONFIRM_PIN, { busy: false, pinLength: 0, error: null }), pad('stash'));
      }
      if (type === 'PIN_CHANGE_RESULT' && s.screen === S.CONFIRM_PIN) {
        if (event.ok) {
          const next = enter(s, S.PIN_CHANGED, { busy: false });
          return out(next, audit('PIN_CHANGED'), timer(next, TIMING.pinChanged));
        }
        const error = event.reason === 'WEAK' ? 'weakPin' : 'pinMismatch';
        return out(enter(s, S.NEW_PIN, { busy: false, pinLength: 0, error }), pad('clearAll'));
      }
      if (type !== 'KEY' || s.busy) return same(s);
      if (key === 'cancel') return out(enter(s, S.MENU, { pinLength: 0, error: null }), pad('clearAll'));
      const typed = pinKeys(s, key);
      if (typed) return typed;
      if (key === 'enter' && s.pinLength === PIN_LENGTH) {
        return out({ ...s, busy: true }, { type: s.screen === S.NEW_PIN ? 'checkNewPin' : 'confirmNewPin' });
      }
      return same(s);
    }

    case S.PIN_CHANGED:
      if (type === 'TIMER') return same(enter(s, S.MENU));
      return same(s);

    case S.TIMEOUT_WARNING:
      if (type === 'OPTION' && opt === 'yes') return same(enter(s, s.returnTo, { returnTo: null }));
      if (type === 'TIMER' || (type === 'OPTION' && opt === 'no') || (type === 'KEY' && key === 'cancel')) {
        return endSession(s, 'timeout');
      }
      return same(s);

    case S.EJECT:
      if (type === 'TIMER') {
        const next = enter(s, S.TAKE_CARD);
        return out(next, timer(next, TIMING.takeCard));
      }
      return same(s);

    case S.TAKE_CARD:
      if (type === 'CARD_TAKEN') {
        const next = enter(s, S.GOODBYE);
        return out(next, hw('takeCard'), timer(next, TIMING.goodbye));
      }
      if (type === 'TIMER') {
        const next = enter(s, S.CARD_FORGOTTEN);
        return out(next, hw('retainCard'), audit('CARD_RETAINED', 'Card not taken'), timer(next, TIMING.forgotten));
      }
      return same(s);

    case S.CARD_FORGOTTEN:
    case S.GOODBYE:
      if (type === 'TIMER') return toIdle(s);
      return same(s);

    default:
      return same(s);
  }
}
