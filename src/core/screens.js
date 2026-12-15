import { CURRENCY_LIST, DEFAULT_CURRENCY, getCurrency } from './currencies.js';
import { strings, translateTxDesc } from './i18n.js';
import { PRESET_IDS, S } from './machine.js';
import { formatEntry, formatMoney, formatWhole } from './money.js';

// Option slots line up with the physical side keys (FDKs) next to the screen: L2-L4 on the left,
// R2-R4 on the right. Digits 1-6 select them in this order as a keyboard shortcut.
export const SLOTS = ['L2', 'L3', 'L4', 'R2', 'R3', 'R4'];
const PRESET_SLOTS = ['L2', 'L3', 'L4', 'R2', 'R3'];
const CURRENCY_SLOTS = ['L2', 'L3', 'L4', 'R2'];

const dots = (n, len = 4) => Array.from({ length: len }, (_, i) => (i < n ? '•' : '_')).join('  ');
const opt = (id, label, slot) => ({ id, label, slot });

function presetOptions(cur) {
  return cur.presets.slice(0, 5).map((major, i) => opt(PRESET_IDS[i], formatWhole(major, cur.code), PRESET_SLOTS[i]));
}

function currencyPageOptions(page, t, activeCode) {
  const pageSize = 4;
  const totalPages = Math.ceil(CURRENCY_LIST.length / pageSize);
  const safePage = Math.max(0, Math.min(page, totalPages - 1));
  const slice = CURRENCY_LIST.slice(safePage * pageSize, safePage * pageSize + pageSize);
  const opts = slice.map((c, i) => {
    const marker = c.code === activeCode ? ' ✓' : '';
    return opt(c.code, `${c.code} (${c.symbol})${marker}`, CURRENCY_SLOTS[i]);
  });
  if (safePage < totalPages - 1) {
    opts.push(opt('nextPage', t.nextPage, 'R3'));
  } else if (safePage > 0) {
    opts.push(opt('prevPage', t.prevPage, 'R3'));
  }
  opts.push(opt(safePage > 0 && safePage < totalPages - 1 ? 'prevPage' : 'back', safePage > 0 && safePage < totalPages - 1 ? t.prevPage : t.back, 'R4'));
  return opts;
}

// Turns machine state into what the ATM screen shows. The same model drives the 3D screen
// in Spline and the 2D mirror in the side panel.
export function describe(state) {
  const t = strings(state.lang);
  const cur = getCurrency(state.currency || DEFAULT_CURRENCY);
  const m = { title: '', lines: [], options: [], footer: t.footer, tone: 'normal', entry: null };
  const set = (patch) => Object.assign(m, patch);

  switch (state.screen) {
    case S.IDLE:
      set({ title: t.welcome, lines: [t.insertCard, t.toBegin, `${cur.code} · ${cur.symbol}`] });
      break;
    case S.OUT_OF_SERVICE:
      set({ title: t.outOfService, lines: [t.tamper, t.sorry], tone: 'alert', footer: '' });
      break;
    case S.READING:
      set({ title: t.reading, lines: [t.pleaseWait], tone: 'busy' });
      break;
    case S.CARD_READ_ERROR:
      set({
        title: t.cardReadError,
        lines: [t.cardReadErrorBody],
        options: [opt('cancel', t.cancel, 'L4'), opt('retry', t.retryRead, 'R4')],
        tone: 'alert',
      });
      break;
    case S.CARD_BLOCKED:
      set({ title: t.blocked, lines: [t.contactBank], tone: 'alert' });
      break;
    case S.LANGUAGE:
      set({
        title: 'Language · Langue · Idioma · Bahasa',
        options: [
          opt('en', 'English', 'L2'),
          opt('fr', 'Français', 'L3'),
          opt('es', 'Español', 'L4'),
          opt('id', 'Bahasa Indonesia', 'R2'),
        ],
      });
      break;
    case S.PIN:
    case S.NEW_PIN:
    case S.CONFIRM_PIN: {
      const title = { [S.PIN]: t.enterPin, [S.NEW_PIN]: t.newPin, [S.CONFIRM_PIN]: t.confirmPin }[state.screen];
      set({
        title,
        lines: [dots(state.pinLength), state.error ? t[state.error] : t.pinPrivacy, t.pinHint],
        options: state.screen === S.PIN ? [opt('biometric', t.biometricOption, 'L4')] : [],
        entry: 'pin',
        tone: state.error ? 'alert' : 'normal',
      });
      break;
    }
    case S.BIOMETRIC_SIM:
      set({
        title: t.biometricTitle,
        lines: [t.biometricSub],
        options: [
          opt('usePin', t.biometricUsePin, 'L4'),
          opt('bioMatch', t.biometricMatch, 'R3'),
          opt('bioFail', t.biometricFail, 'R4'),
        ],
      });
      break;
    case S.VERIFYING:
      set({ title: t.verifying, lines: [t.pleaseWait], tone: 'busy' });
      break;
    case S.PIN_ERROR:
      set({
        title: t.wrongPin,
        lines: [t.triesLeft(state.remaining)],
        options: [opt('cancel', t.cancel, 'L4'), opt('retry', t.retry, 'R4')],
        tone: 'alert',
      });
      break;
    case S.RETAINED:
      set({ title: t.retained, lines: [t.retainedBody, t.contactBank], tone: 'alert' });
      break;
    case S.ACCOUNT:
      set({
        title: t.chooseAccount,
        lines: [`${cur.code} · ${cur.name}`],
        options: [opt('CHECKING', t.CHECKING, 'L3'), opt('SAVINGS', t.SAVINGS, 'R3')],
      });
      break;
    case S.MENU:
      set({
        title: t.menu,
        lines: [`${t[state.account] || ''} · ${cur.code}`],
        options: [
          opt('withdraw', t.withdraw, 'L2'),
          opt('deposit', t.deposit, 'L3'),
          opt('balance', t.balance, 'L4'),
          opt('statement', t.statement, 'R2'),
          opt('more', t.more, 'R3'),
          opt('exit', t.exit, 'R4'),
        ],
      });
      break;
    case S.MORE_MENU:
      set({
        title: t.moreTitle,
        lines: [`${t[state.account] || ''} · ${cur.code}`],
        options: [
          opt('fast', t.fast(formatWhole(cur.fastCashMajor, cur.code)), 'L2'),
          opt('currency', `${t.currencyOption} (${cur.code})`, 'L3'),
          opt('menu', t.mainMenu, 'L4'),
          opt('changePin', t.changePin, 'R2'),
          opt('switchAccount', t.switchAccount, 'R3'),
          opt('exit', t.exit, 'R4'),
        ],
      });
      break;
    case S.CURRENCY:
      set({
        title: t.currencyTitle,
        lines: [`${cur.code} · ${cur.name}`],
        options: currencyPageOptions(state.currencyPage || 0, t, cur.code),
      });
      break;
    case S.BALANCE: {
      const balCur = state.data?.currency || cur.code;
      set({
        title: `${t.balanceTitle} (${balCur})`,
        lines: state.data
          ? [
              `${t.available}: ${formatMoney(state.data.available, balCur)}`,
              `${t.ledger}: ${formatMoney(state.data.ledger, balCur)}`,
              t[state.account],
            ]
          : [t.pleaseWait],
        options: [opt('menu', t.mainMenu, 'L4'), opt('exit', t.exit, 'R4')],
      });
      break;
    }
    case S.STATEMENT:
      set({
        title: `${t.statementTitle} (${cur.code})`,
        lines: state.data
          ? state.data.length
            ? state.data
                .slice(0, 3)
                .map((r) => `${r.date.slice(5)}  ${translateTxDesc(state.lang, r.desc)}  ${formatMoney(r.amount, r.currency || cur.code)}`)
            : [t.noTransactions]
          : [t.pleaseWait],
        options: [opt('menu', t.mainMenu, 'L4'), opt('exit', t.exit, 'R4')],
      });
      break;
    case S.AMOUNT:
      set({
        title: `${t.selectAmount} (${cur.code})`,
        options: [...presetOptions(cur), opt('other', t.other, 'R4')],
      });
      break;
    case S.OTHER: {
      const ruleText = t.amountRules(formatWhole(cur.step, cur.code), formatWhole(cur.dailyLimitMajor, cur.code));
      set({
        title: `${t.enterAmount} (${cur.code})`,
        lines: [formatEntry(state.entry, cur.code), ruleText],
        entry: 'amount',
        tone: state.error ? 'alert' : 'normal',
      });
      break;
    }
    case S.CONFIRM:
      set({
        title: t.confirmTitle,
        lines: [formatMoney(state.amountCents, cur.code), `${t.from} ${t[state.account] || ''} (${cur.code})`],
        options: [opt('back', t.back, 'L4'), opt('receipt', t.withReceipt, 'R3'), opt('noReceipt', t.noReceipt, 'R4')],
      });
      break;
    case S.CARDLESS_AMOUNT:
      set({
        title: `${t.cardlessTitle} (${cur.code})`,
        options: [...presetOptions(cur), opt('other', t.other, 'R4')],
      });
      break;
    case S.CARDLESS_OTHER: {
      const ruleText = t.amountRules(formatWhole(cur.step, cur.code), formatWhole(cur.dailyLimitMajor, cur.code));
      set({
        title: `${t.cardlessTitle} (${cur.code})`,
        lines: [formatEntry(state.entry, cur.code), ruleText],
        entry: 'amount',
        tone: state.error ? 'alert' : 'normal',
      });
      break;
    }
    case S.CARDLESS_QR:
      set({
        title: t.cardlessQrTitle,
        lines: [
          formatMoney(state.amountCents, cur.code),
          state.data?.tokenId || t.pleaseWait,
          t.cardlessQrHint,
        ],
        options: [opt('cancel', t.cancel, 'L4')],
      });
      break;
    case S.DEPOSIT:
      set({
        title: `${t.selectDeposit} (${cur.code})`,
        options: [...presetOptions(cur), opt('other', t.other, 'R4')],
      });
      break;
    case S.DEPOSIT_OTHER: {
      const ruleText = t.depositRules(formatWhole(cur.step, cur.code), formatWhole(cur.maxDepositMajor, cur.code));
      set({
        title: `${t.enterDeposit} (${cur.code})`,
        lines: [formatEntry(state.entry, cur.code), ruleText],
        entry: 'amount',
        tone: state.error ? 'alert' : 'normal',
      });
      break;
    }
    case S.DEPOSIT_CONFIRM:
      set({
        title: t.confirmDepositTitle,
        lines: [formatMoney(state.amountCents, cur.code), `${t.to} ${t[state.account] || ''} (${cur.code})`],
        options: [opt('back', t.back, 'L4'), opt('receipt', t.withReceipt, 'R3'), opt('noReceipt', t.noReceipt, 'R4')],
      });
      break;
    case S.DEPOSITING:
      set({ title: t.depositing, lines: [formatMoney(state.amountCents, cur.code), t.pleaseWait], tone: 'busy' });
      break;
    case S.DEPOSIT_COMPLETE: {
      const depCur = state.data?.currency || cur.code;
      set({
        title: t.depositDone,
        lines: [
          `+${formatMoney(state.amountCents, depCur)}`,
          state.data ? `${t.newBalance}: ${formatMoney(state.data.balance, depCur)}` : '',
          state.receiptPending ? t.takeReceipt : '',
        ].filter(Boolean),
        options: [opt('menu', t.mainMenu, 'L4'), opt('exit', t.exit, 'R4')],
        tone: 'success',
      });
      break;
    }
    case S.AUTHORIZING:
      set({ title: t.authorizing, lines: [t.pleaseWait], tone: 'busy' });
      break;
    case S.DECLINED:
      set({
        title: t.declined,
        lines: [t[state.reason] || state.reason || ''],
        options: [opt('menu', t.mainMenu, 'L4'), opt('exit', t.exit, 'R4')],
        tone: 'alert',
      });
      break;
    case S.RETURN_CARD:
      set({ title: t.takeCardFirst, lines: [t.cashFollows] });
      break;
    case S.DISPENSING:
      set({ title: t.counting, lines: [t.pleaseWait], tone: 'busy' });
      break;
    case S.TAKE_CASH:
      set({ title: t.takeCash, lines: [formatMoney(state.amountCents, cur.code)], tone: 'success' });
      break;
    case S.CASH_RETRACTED:
      set({
        title: t.retracted,
        lines: [t.retractedBody, state.retractionRef ? t.retractionRef(state.retractionRef) : ''].filter(Boolean),
        tone: 'alert',
      });
      break;
    case S.PRINTING:
      set({ title: t.printing, lines: [t.pleaseWait], tone: 'busy' });
      break;
    case S.PIN_CHANGED:
      set({ title: t.pinChanged, tone: 'success' });
      break;
    case S.TIMEOUT_WARNING:
      set({ title: t.moreTime, options: [opt('no', t.no, 'L4'), opt('yes', t.yes, 'R4')] });
      break;
    case S.EJECT:
      set({ title: t.ejecting, lines: [t.pleaseWait], tone: 'busy' });
      break;
    case S.TAKE_CARD:
      set({ title: t.takeCard });
      break;
    case S.CARD_FORGOTTEN:
      set({ title: t.forgotten, lines: [t.forgottenBody], tone: 'alert' });
      break;
    case S.GOODBYE:
      set({ title: t.goodbye, lines: state.receiptPending ? [t.takeReceipt] : [], tone: 'success' });
      break;
    default:
      break;
  }
  m.lines = m.lines.slice(0, 3);
  return m;
}

export const optionForSlot = (model, slot) => model.options.find((o) => o.slot === slot) || null;

export function optionForDigit(model, digit) {
  const slot = SLOTS[Number(digit) - 1];
  return slot ? optionForSlot(model, slot) : null;
}
