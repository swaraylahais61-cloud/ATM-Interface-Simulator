import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createHost } from '../core/bank.js';
import { createCardlessManager, DEFAULT_CARDLESS_TTL_MS } from '../core/cardless.js';
import { CARD_PROFILES, cardSupportsMethod, getCardProfile, maskPan } from '../core/cards.js';
import {
  DEFAULT_CURRENCY,
  getCurrency,
  initialCassettesByCurrency,
  isSupportedCurrency,
  toMajorUnits,
  toMinorUnits,
} from '../core/currencies.js';
import { describeNotes, planDispense, takeNotes } from '../core/dispenser.js';
import { DEFAULT_LANGUAGE, isSupportedLanguage, strings } from '../core/i18n.js';
import { uiStrings } from '../core/i18n-ui.js';
import { createJournal } from '../core/journal.js';
import { CURRENCY_LOCKED, initialState, INTERACTIVE, S, step, TIMING } from '../core/machine.js';
import { formatMoney } from '../core/money.js';
import { createPinPad } from '../core/pinpad.js';
import { loadPreferences, normalizePreferences, savePreferences } from '../core/preferences.js';
import { createReceipt } from '../core/receipts.js';
import { describe, optionForDigit, optionForSlot } from '../core/screens.js';
import { generateArqc, generateCardKey, generateZoneKey, PBKDF2_ITERATIONS, randomHex } from '../core/security.js';
import { clearDemoState, loadDemoState, saveDemoState } from '../core/storage.js';
import {
  buildScreenAnnouncement,
  inspectVoiceAvailability,
  pauseSpeech,
  resumeSpeech,
  speakText,
  stopSpeech,
  subscribeVoices,
} from '../core/voice.js';
import {
  createVoiceCommandSession,
  isVoiceCommandsAllowedOnScreen,
  isVoiceCommandsBlockedOnScreen,
  isVoiceCommandsSupported,
  parseVoiceCommandDetailed,
} from '../core/voice-commands.js';
import { buildContextualAnnouncement, formatSpokenMoney, getVoiceEvents } from '../core/voice-scripts.js';
import { sounds } from './sound.js';
import { useLatest } from './useLatest.js';

const INACTIVITY_MS = 30_000;
const STORAGE_LANG_KEY = 'secure-atm:lang';
const STORAGE_CURRENCY_KEY = 'secure-atm:currency';

const SCREEN_SHOTS = {
  [S.RETURN_CARD]: 'card',
  [S.EJECT]: 'card',
  [S.TAKE_CARD]: 'card',
  [S.CARD_FORGOTTEN]: 'card',
  [S.RETAINED]: 'card',
  [S.DISPENSING]: 'cash',
  [S.TAKE_CASH]: 'cash',
  [S.CASH_RETRACTED]: 'cash',
  [S.DEPOSITING]: 'cash',
  [S.PRINTING]: 'receipt',
  [S.CARDLESS_QR]: 'screen',
};

const KEY_GROUP = { enter: 'Key Enter', clear: 'Key Clear', cancel: 'Key Cancel' };
const keyGroup = (key) => KEY_GROUP[key] || `Key ${key}`;

function loadPreference(key, validator, fallback) {
  try {
    const val = window.localStorage?.getItem(key);
    return validator(val) ? val : fallback;
  } catch {
    return fallback;
  }
}

function savePreference(key, value) {
  try {
    window.localStorage?.setItem(key, value);
  } catch {
    // Storage is optional.
  }
}

async function createServices(persisted = null) {
  const zoneKey = await generateZoneKey();
  const journal = createJournal(persisted?.journalEntries || []);
  const cardless = createCardlessManager({ ttlMs: DEFAULT_CARDLESS_TTL_MS });
  const cards = {};
  for (const profile of CARD_PROFILES) {
    const cardKey = await generateCardKey();
    const persistedCard = persisted?.cards?.[profile.id] || null;
    const host = await createHost({
      zoneKey,
      cardKey,
      pan: profile.pan,
      pin: profile.pin,
      persisted: persistedCard,
    });
    cards[profile.id] = {
      profile,
      cardKey,
      host,
      card: { ...profile, atc: persistedCard?.lastAtc || 0 },
    };
  }
  return {
    zoneKey,
    pad: createPinPad(zoneKey),
    journal,
    cardless,
    cards,
  };
}

// Controller: owns the state machine, runs its effects (timers, crypto, bank calls, 3D
// hardware) and turns user input from the scene, keyboard or side panel into events.
export function useAtm({ rig, active, autoCamera, homeShot = 'operate' }) {
  const [state, setState] = useState(() =>
    initialState({
      lang: loadPreference(STORAGE_LANG_KEY, isSupportedLanguage, DEFAULT_LANGUAGE),
      currency: loadPreference(STORAGE_CURRENCY_KEY, isSupportedCurrency, DEFAULT_CURRENCY),
    }),
  );
  const [prefs, setPrefs] = useState(() => loadPreferences());
  const [trace, setTrace] = useState([]);
  const [journal, setJournal] = useState([]);
  const [receipts, setReceipts] = useState([]);
  const [activeReceipt, setActiveReceipt] = useState(null);
  const [lastReceiptRef, setLastReceiptRef] = useState(null);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [lastCardlessResult, setLastCardlessResult] = useState(null);
  const [nfcStatus, setNfcStatus] = useState('idle'); // idle | reading | success | unsupported | failed
  const [cashDeadline, setCashDeadline] = useState(null);
  const [dispensedNotes, setDispensedNotes] = useState(null);
  const [speechState, setSpeechState] = useState('idle'); // idle | speaking | paused | blocked
  const [voiceRevision, setVoiceRevision] = useState(0);
  const [eventAnnouncement, setEventAnnouncement] = useState('');
  const [voiceCmdState, setVoiceCmdState] = useState('idle'); // idle | listening
  const [lastVoiceTranscript, setLastVoiceTranscript] = useState('');
  const [interimVoiceTranscript, setInterimVoiceTranscript] = useState('');
  const [isOnline, setIsOnline] = useState(() => (typeof navigator !== 'undefined' ? navigator.onLine : true));
  const [attack, setAttack] = useState({ skimmer: false, pinhole: false });
  const [services, setServices] = useState(null);
  const [cassettesByCurrency, setCassettesByCurrency] = useState(initialCassettesByCurrency);
  const [ledgerVersion, setLedgerVersion] = useState(0);

  const stateRef = useRef(state);
  const prefsRef = useLatest(prefs);
  const lastSpokenKeyRef = useRef('');
  const voiceCmdRef = useRef(null);
  const cashWarningTimerRef = useRef(null);
  const forceReadErrorRef = useRef(false);
  const nfcStatusRef = useLatest(nfcStatus);
  const nfcTimerRef = useRef(null);
  const svc = useRef(null);
  const timerRef = useRef(null);
  const cardlessTimerRef = useRef(null);
  const holdRef = useRef(null);
  const lastRequest = useRef(null);
  const lastInput = useRef(0);
  const cassettesRef = useLatest(cassettesByCurrency);
  const receiptsRef = useLatest(receipts);
  const rigRef = useLatest(rig);
  const activeRef = useLatest(active);
  const attackRef = useLatest(attack);

  const model = useMemo(() => describe(state), [state]);
  const cardProfile = useMemo(() => getCardProfile(state.cardId), [state.cardId]);
  const cassettes = cassettesByCurrency[state.currency] || cassettesByCurrency[DEFAULT_CURRENCY];
  const currencyLocked = CURRENCY_LOCKED.has(state.screen);
  const cardLocked = state.screen !== S.IDLE && state.screen !== S.OUT_OF_SERVICE;

  const activeCardService = useCallback((cardId) => {
    const s = svc.current;
    if (!s) return null;
    return s.cards[cardId || stateRef.current.cardId] || s.cards[CARD_PROFILES[0].id];
  }, []);

  const log = useCallback((title, body = '', tone = 'info', code = '') => {
    setTrace((t) => [{ id: `${Date.now()}-${Math.random()}`, at: new Date(), title, body, tone, code }, ...t].slice(0, 60));
  }, []);

  const persistSnapshot = useCallback((nextReceipts, nextCassettes) => {
    const s = svc.current;
    if (!s) return;
    const cardExports = {};
    for (const [id, entry] of Object.entries(s.cards)) {
      cardExports[id] = entry.host.exportState();
    }
    saveDemoState({
      cards: cardExports,
      cassettesByCurrency: nextCassettes || cassettesRef.current,
      receipts: nextReceipts || receiptsRef.current,
      journalEntries: s.journal.entries,
    });
  }, [cassettesRef, receiptsRef]);

  // Persist language, currency, and accessibility/voice preferences.
  useEffect(() => {
    savePreference(STORAGE_LANG_KEY, state.lang);
    if (typeof document !== 'undefined') {
      document.documentElement.lang = state.lang;
    }
  }, [state.lang]);

  useEffect(() => {
    savePreference(STORAGE_CURRENCY_KEY, state.currency);
  }, [state.currency]);

  useEffect(() => {
    const onOnline = () => setIsOnline(true);
    const onOffline = () => setIsOnline(false);
    const offVoices = subscribeVoices(() => setVoiceRevision((v) => v + 1));
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      offVoices();
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  const voiceInfo = useMemo(() => {
    void voiceRevision;
    return inspectVoiceAvailability(state.lang, prefs.voiceLang);
  }, [state.lang, prefs.voiceLang, voiceRevision]);

  const buildSpokenPrompt = useCallback((curState, privacyMode) => {
    return (
      buildContextualAnnouncement(curState, { stringsMap: strings(curState.lang), privacyMode }) ||
      buildScreenAnnouncement(describe(curState), { privacyMode, screen: curState.screen })
    );
  }, []);

  const announceEvent = useCallback(
    (eventKey, ...args) => {
      const cur = stateRef.current;
      const p = prefsRef.current;
      const events = getVoiceEvents(cur.lang);
      const entry = events?.[eventKey];
      const text = typeof entry === 'function' ? entry(...args) : entry;
      if (!text) return;
      setEventAnnouncement(text);
      if (p.voiceEnabled) {
        speakText(text, {
          enabled: true,
          appLang: cur.lang,
          voiceLang: p.voiceLang,
          rate: p.voiceRate,
          volume: p.voiceVolume,
          onState: setSpeechState,
        });
      }
    },
    [prefsRef],
  );

  const updatePrefs = useCallback(
    (patch) => {
      setPrefs((prev) => {
        const next = normalizePreferences({ ...prev, ...patch });
        if (patch.accessibleMode === true && prev.largeText === false) {
          next.largeText = true;
        }
        if (!next.voiceEnabled) {
          stopSpeech();
          setSpeechState('idle');
          lastSpokenKeyRef.current = '';
        } else if (patch.voiceEnabled === true && !prev.voiceEnabled) {
          const cur = stateRef.current;
          const text = buildSpokenPrompt(cur, next.privacyMode);
          setEventAnnouncement('');
          lastSpokenKeyRef.current = `${cur.screen}|${cur.seq}|${cur.lang}|${cur.currency}|${cur.error || ''}|${cur.reason || ''}|${next.voiceLang}|${Boolean(cur.data)}`;
          speakText(text, {
            enabled: true,
            appLang: cur.lang,
            voiceLang: next.voiceLang,
            rate: next.voiceRate,
            volume: next.voiceVolume,
            onState: setSpeechState,
          });
        }
        savePreferences(next);
        return next;
      });
    },
    [buildSpokenPrompt],
  );

  // Initialize services and hydrate non-sensitive persisted demo data.
  useEffect(() => {
    let cancelled = false;
    const persisted = loadDemoState();
    createServices(persisted).then((s) => {
      if (cancelled) return;
      svc.current = s;
      if (persisted?.cassettesByCurrency) {
        setCassettesByCurrency({ ...initialCassettesByCurrency(), ...persisted.cassettesByCurrency });
      }
      if (Array.isArray(persisted?.receipts)) {
        setReceipts(persisted.receipts);
      }
      setJournal(s.journal.entries);
      s.journal.subscribe((entries) => {
        setJournal(entries);
        // Keep persisted journal in sync.
        const cardExports = {};
        for (const [id, entry] of Object.entries(s.cards)) {
          cardExports[id] = entry.host.exportState();
        }
        saveDemoState({
          cards: cardExports,
          cassettesByCurrency: cassettesRef.current,
          receipts: receiptsRef.current,
          journalEntries: entries,
        });
      });
      if (!s.journal.entries.length) {
        s.journal.append('POWER_ON', 'Secure ATM v2 self-test passed');
      }
      setServices(s);
    });
    return () => {
      cancelled = true;
      clearTimeout(timerRef.current);
      clearTimeout(cardlessTimerRef.current);
      clearTimeout(nfcTimerRef.current);
      clearTimeout(cashWarningTimerRef.current);
      voiceCmdRef.current?.stop();
      stopSpeech();
    };
  }, [cassettesRef, receiptsRef]);

  const accountSnapshot = useMemo(() => {
    void ledgerVersion;
    if (!services) return null;
    const entry = services.cards[state.cardId] || services.cards[CARD_PROFILES[0].id];
    const acctKey = state.account || 'CHECKING';
    return {
      checking: entry.host.balance('CHECKING', state.currency),
      savings: entry.host.balance('SAVINGS', state.currency),
      recent: entry.host.recentActivity(acctKey, state.currency),
      blocked: entry.host.snapshot.blocked,
      accountKey: acctKey,
    };
  }, [services, state.cardId, state.currency, state.account, ledgerVersion]);

  // Reliable Context-Aware Voice Guidance: announces meaningful transitions once without repeating on PIN keystrokes.
  const screenAnnouncement = useMemo(
    () => buildSpokenPrompt(state, prefs.privacyMode),
    [buildSpokenPrompt, state, prefs.privacyMode],
  );
  const srAnnouncement = eventAnnouncement || screenAnnouncement;

  const speakCurrentPrompt = useCallback(() => {
    const p = prefsRef.current;
    const cur = stateRef.current;
    const text = buildSpokenPrompt(cur, p.privacyMode);
    setEventAnnouncement('');
    speakText(text, {
      enabled: true,
      appLang: cur.lang,
      voiceLang: p.voiceLang,
      rate: p.voiceRate,
      volume: p.voiceVolume,
      onState: setSpeechState,
    });
  }, [buildSpokenPrompt, prefsRef]);

  const pauseVoice = useCallback(() => {
    if (pauseSpeech()) setSpeechState('paused');
  }, []);

  const resumeVoice = useCallback(() => {
    if (resumeSpeech()) setSpeechState('speaking');
  }, []);

  const stopVoice = useCallback(() => {
    stopSpeech();
    setSpeechState('idle');
  }, []);

  // Automatically stop microphone on pre-auth, PIN, lockout, cancellation, or session end.
  useEffect(() => {
    if (!isVoiceCommandsAllowedOnScreen(state.screen)) {
      voiceCmdRef.current?.stop();
    }
  }, [state.screen]);

  useEffect(() => {
    if (!active || !prefs.voiceEnabled) return;
    const hasBalanceData = state.screen === S.BALANCE && Boolean(state.data);
    const key = `${state.screen}|${state.seq}|${state.lang}|${state.currency}|${state.error || ''}|${state.reason || ''}|${prefs.voiceLang}|${hasBalanceData}`;
    if (lastSpokenKeyRef.current === key) return;
    lastSpokenKeyRef.current = key;
    if (!screenAnnouncement) return;
    speakText(screenAnnouncement, {
      enabled: true,
      appLang: state.lang,
      voiceLang: prefs.voiceLang,
      rate: prefs.voiceRate,
      volume: prefs.voiceVolume,
      onState: setSpeechState,
    });
  }, [
    active,
    state.screen,
    state.seq,
    state.lang,
    state.currency,
    state.error,
    state.reason,
    state.data,
    prefs.voiceEnabled,
    prefs.voiceLang,
    prefs.voiceRate,
    prefs.voiceVolume,
    screenAnnouncement,
  ]);

  // `dispatch` and `runEffects` call each other, so they go through refs.
  const dispatchRef = useRef(null);
  const dispatch = useCallback((event) => dispatchRef.current?.(event), []);

  const runHardware = useCallback(
    (cmd) => {
      const r = rigRef.current;
      if (!r || !activeRef.current) return;
      const run = {
        idle: () => {
          setDispensedNotes(null);
          setCashDeadline(null);
          r.reset(attackRef.current);
          r.awaitingCard(true);
        },
        insertCard: () => r.insertCard(),
        tapCard: () => r.tapCard(),
        ejectCard: () => r.ejectCard(),
        takeCard: () => r.takeCard(),
        retainCard: () => r.retainCard(),
        countCash: () => {},
        presentCash: () => r.presentCash(),
        takeCash: () => r.takeCash(),
        retractCash: () => r.retractCash(),
        printReceipt: () => r.printReceipt(),
        takeReceipt: () => r.takeReceipt(),
        alarm: () => r.alarm(true),
      }[cmd];
      run?.();
    },
    [rigRef, activeRef, attackRef],
  );

  const runEffect = useCallback(
    async (e) => {
      const s = svc.current;
      if (!s) return;
      const cur = () => stateRef.current;
      const cardSvc = activeCardService();
      if (!cardSvc) return;
      const allUi = uiStrings(cur().lang);
      const tr = allUi.inspector.trace;
      const tr2 = allUi.tracePhase2;
      const tr3 = allUi.tracePhase3;

      switch (e.type) {
        case 'timer':
          clearTimeout(timerRef.current);
          timerRef.current = setTimeout(() => {
            const st = stateRef.current;
            if (st.screen === S.TAKE_CASH) {
              const ref = `RET-${new Date().toISOString().slice(0, 10).replace(/-/g, '')}-${randomHex(3)}`;
              dispatch({ type: 'TIMER', seq: e.seq, ref });
            } else {
              dispatch({ type: 'TIMER', seq: e.seq });
            }
          }, e.ms);
          break;
        case 'cashPresented': {
          const { amountCents, currency, seq } = cur();
          setCashDeadline(Date.now() + TIMING.takeCash);
          clearTimeout(cashWarningTimerRef.current);
          cashWarningTimerRef.current = setTimeout(() => {
            if (stateRef.current.screen === S.TAKE_CASH && stateRef.current.seq === seq) {
              announceEvent('cashWarning', 10);
            }
          }, Math.max(1000, TIMING.takeCash - 10_000));
          log(
            tr3.cashPresentedTitle,
            tr3.cashPresentedBody(formatMoney(amountCents, currency), Math.round(TIMING.takeCash / 1000)),
            'info',
          );
          break;
        }
        case 'timeExtended': {
          const extraMs = e.extraMs || 15_000;
          const { seq } = cur();
          const newDeadline = Date.now() + TIMING.takeCash + extraMs;
          setCashDeadline(newDeadline);
          clearTimeout(cashWarningTimerRef.current);
          cashWarningTimerRef.current = setTimeout(() => {
            if (stateRef.current.screen === S.TAKE_CASH && stateRef.current.seq === seq) {
              announceEvent('cashWarning', 10);
            }
          }, Math.max(1000, TIMING.takeCash + extraMs - 10_000));
          announceEvent('timeExtended');
          break;
        }
        case 'biometricLog': {
          log(
            e.matched ? tr3.biometricMatchTitle : tr3.biometricFailTitle,
            e.matched ? tr3.biometricMatchBody : tr3.biometricFailBody,
            e.matched ? 'ok' : 'warn',
          );
          if (!e.matched) sounds.error();
          else sounds.ok();
          break;
        }
        case 'hw':
          if (e.cmd === 'idle') {
            setDispensedNotes(null);
            setCashDeadline(null);
          }
          runHardware(e.cmd);
          break;
        case 'audit':
          // CASH_TAKEN / CASH_DEPOSITED are logged with receiptRef inside complete/deposit.
          if (e.kind !== 'CASH_TAKEN' && e.kind !== 'CASH_DEPOSITED') {
            s.journal.append(e.kind, e.detail);
          }
          break;
        case 'pinpad':
          if (e.op === 'press') s.pad.press(e.digit);
          else s.pad[e.op]?.();
          break;
        case 'checkCard': {
          if (forceReadErrorRef.current) {
            forceReadErrorRef.current = false;
            log(allUi.phase6.simCardReadFailTitle, allUi.phase6.simCardReadFailBody, 'warn');
            sounds.error();
            dispatch({ type: 'CARD_STATUS', status: 'read_error' });
            break;
          }
          const { status } = cardSvc.host.checkCard();
          const profileText = allUi.operator.cardSelector.profiles[cardSvc.profile.id]?.name || cardSvc.profile.id;
          const body =
            tr.cardReadBody(profileText, maskPan(cardSvc.card.pan), status) +
            (cardSvc.profile.simulatedCrypto ? ` ${tr.cryptoBridgeNote}` : '');
          log(tr.cardReadTitle, body, cardSvc.profile.simulatedCrypto ? 'secure' : 'info');
          dispatch({ type: 'CARD_STATUS', status });
          break;
        }
        case 'verifyPin': {
          const enc = await s.pad.encrypt(cardSvc.card.pan);
          log(tr.pinEncryptedTitle, tr.pinEncryptedBody, 'secure', `iv ${enc.iv}\nct ${enc.ciphertext}`);
          const r = await cardSvc.host.verifyPin(enc);
          log(
            r.ok ? tr.pinVerifiedTitle : tr.pinRejectedTitle,
            tr.pinCheckBody(PBKDF2_ITERATIONS.toLocaleString(), r.remaining),
            r.ok ? 'ok' : 'warn',
            r.hashPreview ? `hash ${r.hashPreview}…` : '',
          );
          if (!r.ok) sounds.error();
          setLedgerVersion((v) => v + 1);
          persistSnapshot();
          dispatch({ type: 'PIN_RESULT', ...r });
          break;
        }
        case 'fetch': {
          const { account, currency } = cur();
          const data =
            e.what === 'balance'
              ? cardSvc.host.balance(account, currency)
              : cardSvc.host.statement(account, currency);
          dispatch({ type: 'DATA', data });
          break;
        }
        case 'authorize': {
          const { amountCents, account, currency, method, receipt } = cur();
          const curCassettes = cassettesRef.current[currency] || cassettesRef.current[DEFAULT_CURRENCY];
          const amountMajor = toMajorUnits(amountCents, currency);
          const plan = planDispense(amountMajor, curCassettes);
          if (!plan) {
            log(tr.dispenseFailTitle, tr.dispenseFailBody(formatMoney(amountCents, currency)), 'warn');
            dispatch({ type: 'AUTH_RESULT', approved: false, reason: 'CANNOT_DISPENSE' });
            break;
          }
          cardSvc.card.atc += 1;
          const un = randomHex(4);
          const arqc = await generateArqc(cardSvc.cardKey, {
            pan: cardSvc.card.pan,
            amountCents,
            atc: cardSvc.card.atc,
            un,
            currency,
          });
          const request = { account, amountCents, atc: cardSvc.card.atc, un, arqc, currency, cardId: cardSvc.profile.id };
          lastRequest.current = request;
          log(
            tr.arqcTitle,
            tr.arqcBody(currency),
            'secure',
            `ATC ${request.atc} · UN ${un} · ${currency}\nARQC ${arqc}`,
          );
          const r = await cardSvc.host.authorize(request);
          if (r.approved) {
            holdRef.current = {
              holdId: r.holdId,
              notes: plan.notes,
              amountCents,
              currency,
              account,
              cardId: cardSvc.profile.id,
              method: method || 'chip',
              txType: 'WITHDRAWAL',
              paperRequested: receipt,
            };
            setDispensedNotes(plan.notes);
            log(
              tr.hostApprovedTitle,
              tr.hostApprovedBody(request.atc, r.previousAtc, describeNotes(plan.notes, currency)),
              'ok',
            );
          } else {
            log(tr.hostDeclinedTitle, r.reason, 'warn');
            sounds.error();
          }
          setLedgerVersion((v) => v + 1);
          dispatch({ type: 'AUTH_RESULT', ...r });
          break;
        }
        case 'createCardless': {
          const { amountCents, account, currency, cardId, seq } = cur();
          clearTimeout(cardlessTimerRef.current);
          const challenge = s.cardless.createChallenge({ account: account || 'CHECKING', amountCents, currency, cardId });
          setLastCardlessResult(null);
          log(
            tr2.cardlessCreatedTitle,
            tr2.cardlessCreatedBody(challenge.tokenId, formatMoney(amountCents, currency), Math.round(DEFAULT_CARDLESS_TTL_MS / 1000)),
            'secure',
            `QR ${challenge.qrPayload}`,
          );
          dispatch({ type: 'CARDLESS_READY', challenge });
          cardlessTimerRef.current = setTimeout(() => {
            if (stateRef.current.screen === S.CARDLESS_QR && stateRef.current.seq === seq) {
              dispatch({ type: 'CARDLESS_EXPIRED' });
            }
          }, DEFAULT_CARDLESS_TTL_MS + 200);
          break;
        }
        case 'cancelCardless': {
          clearTimeout(cardlessTimerRef.current);
          const tokenId = cur().data?.tokenId;
          if (tokenId) s.cardless.cancel(tokenId);
          setMobileOpen(false);
          break;
        }
        case 'authorizeCardless': {
          clearTimeout(cardlessTimerRef.current);
          const { amountCents, account, currency, receipt } = cur();
          const consumed = await s.cardless.consume(e.tokenId);
          if (!consumed.ok) {
            log(tr2.cardlessRejectedTitle, consumed.reason, 'warn');
            sounds.error();
            dispatch({ type: 'AUTH_RESULT', approved: false, reason: consumed.reason });
            break;
          }
          const curCassettes = cassettesRef.current[currency] || cassettesRef.current[DEFAULT_CURRENCY];
          const plan = planDispense(toMajorUnits(amountCents, currency), curCassettes);
          if (!plan) {
            log(tr.dispenseFailTitle, tr.dispenseFailBody(formatMoney(amountCents, currency)), 'warn');
            sounds.error();
            dispatch({ type: 'AUTH_RESULT', approved: false, reason: 'CANNOT_DISPENSE' });
            break;
          }
          const r = cardSvc.host.authorizeCardless({
            account: account || 'CHECKING',
            amountCents,
            currency,
            tokenId: e.tokenId,
          });
          if (r.approved) {
            holdRef.current = {
              holdId: r.holdId,
              notes: plan.notes,
              amountCents,
              currency,
              account: account || 'CHECKING',
              cardId: cardSvc.profile.id,
              method: 'qr',
              txType: 'CARDLESS_WITHDRAWAL',
              paperRequested: receipt,
              tokenId: e.tokenId,
            };
            setDispensedNotes(plan.notes);
            log(
              tr2.cardlessConsumedTitle,
              tr2.cardlessConsumedBody(e.tokenId, formatMoney(amountCents, currency)),
              'ok',
              `PROOF ${consumed.proofPreview}…`,
            );
          } else {
            log(tr2.cardlessRejectedTitle, r.reason, 'warn');
            sounds.error();
          }
          setLedgerVersion((v) => v + 1);
          dispatch({ type: 'AUTH_RESULT', ...r });
          break;
        }
        case 'deposit': {
          const { amountCents, account, currency, method, receipt } = cur();
          cardSvc.card.atc += 1;
          const un = randomHex(4);
          const arqc = await generateArqc(cardSvc.cardKey, {
            pan: cardSvc.card.pan,
            amountCents,
            atc: cardSvc.card.atc,
            un,
            currency,
            txType: 'DEPOSIT',
          });
          log(
            tr.arqcTitle,
            tr.arqcBody(currency),
            'secure',
            `ATC ${cardSvc.card.atc} · UN ${un} · DEPOSIT ${currency}\nARQC ${arqc}`,
          );
          const r = await cardSvc.host.deposit({
            account,
            amountCents,
            atc: cardSvc.card.atc,
            un,
            arqc,
            currency,
          });
          if (r.approved) {
            sounds.ok();
            const receiptRecord = createReceipt({
              txType: 'DEPOSIT',
              status: 'COMPLETED',
              amountMinor: amountCents,
              currency,
              account,
              pan: cardSvc.card.pan,
              method: method || 'chip',
              balanceAfterMinor: r.balance,
              paperRequested: receipt,
            });
            const updatedReceipts = [receiptRecord, ...receiptsRef.current].slice(0, 50);
            setReceipts(updatedReceipts);
            setLastReceiptRef(receiptRecord.ref);
            await s.journal.append(
              'CASH_DEPOSITED',
              `${formatMoney(amountCents, currency)} (${currency}) · ${receiptRecord.ref}`,
              { receiptRef: receiptRecord.ref },
            );
            persistSnapshot(updatedReceipts);
            log(
              tr.depositCreditedTitle,
              tr.depositCreditedBody(formatMoney(amountCents, currency), currency, cardSvc.card.atc),
              'ok',
            );
          } else {
            sounds.error();
            log(tr.depositDeclinedTitle, r.reason, 'warn');
          }
          setLedgerVersion((v) => v + 1);
          dispatch({ type: 'DEPOSIT_RESULT', ...r });
          break;
        }
        case 'complete': {
          const hold = holdRef.current;
          clearTimeout(cashWarningTimerRef.current);
          setCashDeadline(null);
          setDispensedNotes(null);
          if (!hold) break;
          const holdCardSvc = activeCardService(hold.cardId);
          holdCardSvc?.host.complete(hold.holdId);
          const updatedCassettes = {
            ...cassettesRef.current,
            [hold.currency]: takeNotes(cassettesRef.current[hold.currency], hold.notes),
          };
          setCassettesByCurrency(updatedCassettes);
          const balAfter = holdCardSvc?.host.balance(hold.account, hold.currency)?.available ?? null;
          const receiptRecord = createReceipt({
            txType: hold.txType || 'WITHDRAWAL',
            status: 'COMPLETED',
            amountMinor: hold.amountCents,
            currency: hold.currency,
            account: hold.account,
            pan: hold.method === 'qr' ? null : holdCardSvc?.card.pan,
            method: hold.method || 'chip',
            balanceAfterMinor: balAfter,
            paperRequested: hold.paperRequested,
          });
          const updatedReceipts = [receiptRecord, ...receiptsRef.current].slice(0, 50);
          setReceipts(updatedReceipts);
          setLastReceiptRef(receiptRecord.ref);
          if (hold.method === 'qr') {
            setLastCardlessResult({
              status: 'COMPLETED',
              receiptRef: receiptRecord.ref,
              amountMinor: hold.amountCents,
              currency: hold.currency,
            });
          }
          await s.journal.append(
            'CASH_TAKEN',
            `${formatMoney(hold.amountCents, hold.currency)} (${hold.currency}) · ${receiptRecord.ref}`,
            { receiptRef: receiptRecord.ref },
          );
          log(tr.cashTakenTitle, tr.cashTakenBody(formatMoney(hold.amountCents, hold.currency)), 'ok');
          holdRef.current = null;
          setLedgerVersion((v) => v + 1);
          persistSnapshot(updatedReceipts, updatedCassettes);
          break;
        }
        case 'reverse': {
          const hold = holdRef.current;
          clearTimeout(cashWarningTimerRef.current);
          setCashDeadline(null);
          if (!hold) break;
          const holdCardSvc = activeCardService(hold.cardId);
          holdCardSvc?.host.reverse(hold.holdId);
          const retRef = cur().retractionRef;
          if (cur().screen === S.CASH_RETRACTED && retRef) {
            log(tr3.cashRetractedTitle, tr3.cashRetractedBody(formatMoney(hold.amountCents, hold.currency), retRef), 'warn');
          } else {
            log(tr.holdReversedTitle, tr.holdReversedBody(formatMoney(hold.amountCents, hold.currency)), 'warn');
          }
          holdRef.current = null;
          setLedgerVersion((v) => v + 1);
          break;
        }
        case 'checkNewPin':
          dispatch({ type: 'NEW_PIN_CHECKED', weak: s.pad.isWeak() });
          break;
        case 'confirmNewPin': {
          if (!s.pad.matchesStash()) {
            s.pad.clearAll();
            dispatch({ type: 'PIN_CHANGE_RESULT', ok: false, reason: 'MISMATCH' });
            break;
          }
          const enc = await s.pad.encrypt(cardSvc.card.pan);
          const r = await cardSvc.host.changePin(enc);
          log(r.ok ? tr.pinChangedTitle : tr.pinChangeRefusedTitle, tr.pinChangeBody, r.ok ? 'ok' : 'warn');
          dispatch({ type: 'PIN_CHANGE_RESULT', ...r });
          break;
        }
        default:
          break;
      }
    },
    [activeCardService, announceEvent, dispatch, log, persistSnapshot, runHardware, cassettesRef, receiptsRef],
  );

  useLayoutEffect(() => {
    dispatchRef.current = (event) => {
      const { state: next, effects } = step(stateRef.current, event);
      if (next.screen !== stateRef.current.screen) setEventAnnouncement('');
      stateRef.current = next;
      setState(next);
      effects.forEach((e) => runEffect(e));
    };
  }, [runEffect]);

  // Mirror the screen and camera into the 3D scene while the simulator owns it.
  useEffect(() => {
    if (!active || !rig) return;
    rig.renderScreen(model);
  }, [active, rig, model]);

  const lastShot = useRef(null);
  useEffect(() => {
    if (!active || !rig || !autoCamera) return;
    const shot =
      state.screen === S.READING ? (state.method === 'nfc' ? 'nfc' : 'card') : SCREEN_SHOTS[state.screen] || homeShot;
    if (shot !== lastShot.current) {
      lastShot.current = shot;
      rig.look(shot, 1300);
    }
  }, [active, rig, autoCamera, homeShot, state.screen, state.method]);

  // When the simulator takes over the scene, put the hardware back to match the session.
  useEffect(() => {
    if (!active || !rig) return;
    lastShot.current = null;
    rig.reset(attackRef.current);
    rig.awaitingCard(stateRef.current.screen === S.IDLE);
    if (stateRef.current.screen === S.OUT_OF_SERVICE) rig.alarm(true);
    rig.renderScreen(describe(stateRef.current));
  }, [active, rig, attackRef]);

  useEffect(() => {
    const t = setInterval(() => {
      if (INTERACTIVE.has(stateRef.current.screen) && Date.now() - lastInput.current > INACTIVITY_MS) {
        lastInput.current = Date.now();
        dispatch({ type: 'INACTIVITY' });
      }
    }, 1000);
    return () => clearInterval(t);
  }, [dispatch]);

  const touch = () => (lastInput.current = Date.now());

  const setLanguage = useCallback(
    (lang) => {
      if (!isSupportedLanguage(lang)) return;
      dispatch({ type: 'SET_LANGUAGE', lang });
    },
    [dispatch],
  );

  const setCurrency = useCallback(
    (currency) => {
      if (!isSupportedCurrency(currency)) return;
      dispatch({ type: 'SET_CURRENCY', currency });
    },
    [dispatch],
  );

  const setCardId = useCallback(
    (cardId) => {
      clearTimeout(nfcTimerRef.current);
      setNfcStatus('idle');
      dispatch({ type: 'SET_CARD', cardId });
    },
    [dispatch],
  );

  const insertCard = useCallback(
    (method = 'chip', { simulateNfcFail = false } = {}) => {
      touch();
      const cur = stateRef.current;
      if (cur.screen !== S.IDLE) return;
      if (method === 'nfc' && nfcStatusRef.current === 'reading') return;
      const profile = getCardProfile(cur.cardId);
      if (!cardSupportsMethod(profile, method)) {
        const ui = uiStrings(cur.lang);
        const profileName = ui.operator.cardSelector.profiles[profile.id]?.name || profile.id;
        if (method === 'nfc') setNfcStatus('unsupported');
        log(ui.inspector.trace.unsupportedMethodTitle, ui.inspector.trace.unsupportedMethodBody(profileName, method), 'warn');
        sounds.error();
        return;
      }
      if (method === 'nfc') {
        clearTimeout(nfcTimerRef.current);
        setNfcStatus('reading');
        nfcTimerRef.current = setTimeout(() => {
          if (stateRef.current.screen !== S.IDLE) {
            setNfcStatus('idle');
            return;
          }
          if (simulateNfcFail) {
            setNfcStatus('failed');
            const tr3 = uiStrings(stateRef.current.lang).tracePhase3;
            log(tr3.nfcReadFailedTitle, tr3.nfcReadFailedBody, 'warn');
            sounds.error();
            return;
          }
          setNfcStatus('success');
          sounds.ok();
          dispatch({ type: 'CARD_INSERT', method: 'nfc' });
        }, 380);
        return;
      }
      setNfcStatus('idle');
      dispatch({ type: 'CARD_INSERT', method });
    },
    [dispatch, log, nfcStatusRef],
  );

  const simulateNfcFailure = useCallback(() => {
    insertCard('nfc', { simulateNfcFail: true });
  }, [insertCard]);

  const simulateCardReadError = useCallback(() => {
    touch();
    const cur = stateRef.current;
    if (cur.screen !== S.IDLE) return;
    forceReadErrorRef.current = true;
    const profile = getCardProfile(cur.cardId);
    const defaultMethod = profile.methods.includes('chip') ? 'chip' : 'nfc';
    insertCard(defaultMethod);
  }, [insertCard]);

  const extendCashTime = useCallback(() => {
    touch();
    if (stateRef.current.screen === S.TAKE_CASH && !stateRef.current.timeExtended) {
      dispatch({ type: 'EXTEND_TIME' });
    }
  }, [dispatch]);

  const resetNfcStatus = useCallback(() => {
    clearTimeout(nfcTimerRef.current);
    setNfcStatus('idle');
  }, []);

  const quickWithdraw = useCallback(
    (amountCents) => {
      touch();
      if (stateRef.current.screen === S.MENU) {
        dispatch({ type: 'QUICK_WITHDRAW', amountCents });
      }
    },
    [dispatch],
  );

  const retractCashNow = useCallback(() => {
    if (stateRef.current.screen !== S.TAKE_CASH) return;
    clearTimeout(timerRef.current);
    const ref = `RET-${new Date().toISOString().slice(0, 10).replace(/-/g, '')}-${randomHex(3)}`;
    dispatch({ type: 'RETRACT_NOW', ref });
  }, [dispatch]);

  const triggerInactivityTimeout = useCallback(() => {
    if (!INTERACTIVE.has(stateRef.current.screen) || stateRef.current.busy) return;
    const tr3 = uiStrings(stateRef.current.lang).tracePhase3;
    log(tr3.timeoutTriggeredTitle, tr3.timeoutTriggeredBody, 'info');
    dispatch({ type: 'INACTIVITY' });
  }, [dispatch, log]);

  const startCardless = useCallback(() => {
    touch();
    if (stateRef.current.screen === S.IDLE) {
      dispatch({ type: 'START_CARDLESS' });
    }
  }, [dispatch]);

  const inspectCardlessToken = useCallback((rawInput) => {
    const s = svc.current;
    if (!s) return { ok: false, reason: 'TOKEN_NOT_FOUND' };
    return s.cardless.inspect(rawInput);
  }, []);

  const approveCardlessToken = useCallback(
    async (rawInput, { receipt = false } = {}) => {
      const s = svc.current;
      if (!s) return { ok: false, reason: 'TOKEN_NOT_FOUND' };
      const res = await s.cardless.approve(rawInput, { receipt });
      if (res.ok) {
        const tr2 = uiStrings(stateRef.current.lang).tracePhase2;
        log(tr2.cardlessApprovedTitle, tr2.cardlessApprovedBody(res.challenge.tokenId, res.proofPreview), 'secure');
        setLastCardlessResult({
          status: 'APPROVED',
          tokenId: res.challenge.tokenId,
          amountMinor: res.challenge.amountCents,
          currency: res.challenge.currency,
        });
        dispatch({ type: 'CARDLESS_APPROVED', tokenId: res.challenge.tokenId, receipt });
      }
      return res;
    },
    [dispatch, log],
  );

  const declineCardlessToken = useCallback(
    (rawInput) => {
      const s = svc.current;
      if (s && rawInput) s.cardless.cancel(rawInput);
      setMobileOpen(false);
      if (stateRef.current.screen === S.CARDLESS_QR) {
        dispatch({ type: 'KEY', key: 'cancel' });
      }
    },
    [dispatch],
  );

  const openReceiptByRef = useCallback(
    (ref) => {
      const found = receiptsRef.current.find((r) => r.ref === ref);
      if (found) setActiveReceipt(found);
    },
    [receiptsRef],
  );

  const closeReceipt = useCallback(() => setActiveReceipt(null), []);

  const pressKey = useCallback(
    (key) => {
      if (!svc.current) return;
      touch();
      sounds.key();
      rigRef.current?.pressKey(keyGroup(key));
      const cur = stateRef.current;
      const m = describe(cur);
      if (/^\d$/.test(key) && !m.entry && m.options.length) {
        const o = optionForDigit(m, key);
        if (o) {
          rigRef.current?.pressKey(`FDK ${o.slot}`);
          rigRef.current?.flashOption(o.slot);
          dispatch({ type: 'OPTION', id: o.id });
        }
        return;
      }
      if (cur.screen === S.IDLE && key === 'enter') {
        const profile = getCardProfile(cur.cardId);
        const defaultMethod = profile.methods.includes('chip') ? 'chip' : 'nfc';
        insertCard(defaultMethod);
        return;
      }
      dispatch({ type: 'KEY', key });
    },
    [dispatch, insertCard, rigRef],
  );

  const pressSlot = useCallback(
    (slot) => {
      touch();
      sounds.key();
      rigRef.current?.pressKey(`FDK ${slot}`);
      const o = optionForSlot(describe(stateRef.current), slot);
      if (!o) return;
      rigRef.current?.flashOption(slot);
      dispatch({ type: 'OPTION', id: o.id });
    },
    [dispatch, rigRef],
  );

  const chooseOption = useCallback(
    (id) => {
      if (id === 'bioMatch' && activeCardService()?.host.snapshot.blocked) {
        sounds.error();
        dispatch({ type: 'RESET' });
        return;
      }
      const o = describe(stateRef.current).options.find((x) => x.id === id);
      if (o) pressSlot(o.slot);
    },
    [activeCardService, dispatch, pressSlot],
  );

  const takeCard = useCallback(() => (touch(), dispatch({ type: 'CARD_TAKEN' })), [dispatch]);
  const takeCash = useCallback(() => (touch(), dispatch({ type: 'CASH_TAKEN' })), [dispatch]);
  const takeReceipt = useCallback(() => {
    touch();
    dispatch({ type: 'RECEIPT_TAKEN' });
    if (lastReceiptRef) {
      openReceiptByRef(lastReceiptRef);
    } else if (receiptsRef.current[0]) {
      setActiveReceipt(receiptsRef.current[0]);
    }
  }, [dispatch, lastReceiptRef, openReceiptByRef, receiptsRef]);

  // Clicks on scene objects arrive by name from the Spline bridge.
  const handleSceneClick = useCallback(
    (name) => {
      if (!name) return;
      const screen = stateRef.current.screen;
      const tr = uiStrings(stateRef.current.lang).inspector.trace;
      let m;
      if ((m = name.match(/^Key (.+?) (Cap|Label|Dot)$/))) {
        const k = m[1];
        if (/^\d$/.test(k)) pressKey(k);
        else if (KEY_GROUP[k.toLowerCase()]) pressKey(k.toLowerCase());
        else rigRef.current?.pressKey(`Key ${k}`);
      } else if ((m = name.match(/^(?:FDK|Screen Btn|Screen Opt) ([LR]\d)(?: Edge)?$/))) {
        pressSlot(m[1]);
      } else if (/^(Card (Body|Chip|Stripe|Slot|Throat|Reader Bezel))$/.test(name)) {
        if (screen === S.IDLE) insertCard('chip');
        else if (screen === S.RETURN_CARD || screen === S.TAKE_CARD) takeCard();
      } else if (name.startsWith('NFC Pad')) {
        insertCard('nfc');
      } else if (name.startsWith('Cash')) {
        if (screen === S.TAKE_CASH) takeCash();
      } else if (name === 'Receipt') {
        takeReceipt();
      } else if (name.startsWith('Skimmer')) {
        log(tr.skimmerClickTitle, tr.skimmerClickBody, 'warn');
      }
    },
    [insertCard, log, pressKey, pressSlot, takeCard, takeCash, takeReceipt, rigRef],
  );

  // --- attack lab -------------------------------------------------------------------------
  const setSkimmer = useCallback(
    (on) => {
      const tr = uiStrings(stateRef.current.lang).inspector.trace;
      setAttack((a) => ({ ...a, skimmer: on }));
      rigRef.current?.setSkimmer(on);
      if (on) {
        log(tr.skimmerAttachedTitle, tr.skimmerAttachedBody, 'warn');
        setTimeout(() => {
          const latestTr = uiStrings(stateRef.current.lang).inspector.trace;
          dispatch({ type: 'SET_TAMPER', on: true });
          log(latestTr.skimmerTrippedTitle, latestTr.skimmerTrippedBody, 'secure');
        }, 1200);
      } else {
        rigRef.current?.alarm(false);
        dispatch({ type: 'SET_TAMPER', on: false });
        log(tr.skimmerRemovedTitle, tr.skimmerRemovedBody, 'ok');
      }
    },
    [dispatch, log, rigRef],
  );

  const setPinhole = useCallback(
    (on) => {
      const tr = uiStrings(stateRef.current.lang).inspector.trace;
      setAttack((a) => ({ ...a, pinhole: on }));
      rigRef.current?.setPinhole(on);
      if (on) {
        log(tr.pinholeTitle, tr.pinholeBody, 'warn');
      }
    },
    [log, rigRef],
  );

  const replayAttack = useCallback(async () => {
    const tr = uiStrings(stateRef.current.lang).inspector.trace;
    const req = lastRequest.current;
    if (!svc.current) return;
    if (!req) {
      log(tr.replayEmptyTitle, tr.replayEmptyBody, 'info');
      return;
    }
    const cardSvc = activeCardService(req.cardId);
    if (!cardSvc) return;
    const replay = await cardSvc.host.authorize(req);
    log(tr.replayDoneTitle, tr.replayDoneBody(req.atc, replay.reason), 'secure');
    const cur = getCurrency(req.currency || DEFAULT_CURRENCY);
    const forgedAmount = toMinorUnits(cur.dailyLimitMajor, cur.code);
    const forged = await cardSvc.host.authorize({ ...req, atc: req.atc + 1000, amountCents: forgedAmount });
    log(tr.forgeDoneTitle, tr.forgeDoneBody(formatMoney(forgedAmount, cur.code), forged.reason), 'secure');
  }, [activeCardService, log]);

  const waitFor = (pred, ms = 8000) =>
    new Promise((resolve) => {
      const t0 = Date.now();
      const t = setInterval(() => {
        if (pred(stateRef.current) || Date.now() - t0 > ms) {
          clearInterval(t);
          resolve(stateRef.current);
        }
      }, 100);
    });
  const pause = (ms) => new Promise((r) => setTimeout(r, ms));

  const bruteForce = useCallback(async () => {
    const guesses = ['0000', '1111', '2580', '9999', '1212'];
    const tr = uiStrings(stateRef.current.lang).inspector.trace;
    log(tr.bruteStartTitle, tr.bruteStartBody, 'warn');
    if (stateRef.current.screen === S.IDLE) {
      const profile = getCardProfile(stateRef.current.cardId);
      insertCard(profile.methods.includes('chip') ? 'chip' : 'nfc');
    }
    await waitFor((st) => st.screen === S.LANGUAGE || st.screen === S.CARD_BLOCKED || st.screen === S.OUT_OF_SERVICE);
    if (stateRef.current.screen === S.LANGUAGE) chooseOption(stateRef.current.lang || 'en');
    for (const guess of guesses) {
      const st = await waitFor(
        (x) => x.screen === S.PIN || x.screen === S.PIN_ERROR || x.screen === S.RETAINED || x.screen === S.IDLE,
        9000,
      );
      if (st.screen === S.PIN_ERROR) {
        pressKey('enter');
        await waitFor((x) => x.screen === S.PIN);
      } else if (st.screen !== S.PIN) break;
      for (const d of guess) {
        pressKey(d);
        await pause(220);
      }
      pressKey('enter');
      await waitFor((x) => x.screen !== S.VERIFYING && x.screen !== S.PIN);
      if (stateRef.current.screen === S.RETAINED) break;
    }
    const cardSvc = activeCardService();
    if (stateRef.current.screen === S.RETAINED || cardSvc?.host.snapshot.blocked) {
      const latestTr = uiStrings(stateRef.current.lang).inspector.trace;
      log(latestTr.bruteStoppedTitle, latestTr.bruteStoppedBody, 'secure');
    }
  }, [activeCardService, chooseOption, insertCard, log, pressKey]);

  const unblockCard = useCallback(() => {
    const cardSvc = activeCardService();
    const tr = uiStrings(stateRef.current.lang).inspector.trace;
    cardSvc?.host.unblock();
    setLedgerVersion((v) => v + 1);
    persistSnapshot();
    log(tr.unblockedTitle, tr.unblockedBody, 'ok');
  }, [activeCardService, log, persistSnapshot]);

  const tamperJournal = useCallback(async () => {
    const s = svc.current;
    const tr = uiStrings(stateRef.current.lang).inspector.trace;
    if (!s || s.journal.entries.length < 2) return;
    const victim = s.journal.entries[Math.max(1, s.journal.entries.length - 3)];
    s.journal.tamper(victim.seq, victim.detail + ' (edited)');
    log(tr.journalTamperedTitle, tr.journalTamperedBody(victim.seq), 'warn');
  }, [log]);

  const verifyJournal = useCallback(async () => {
    const r = await svc.current?.journal.verify();
    const tr = uiStrings(stateRef.current.lang).inspector.trace;
    if (!r) return null;
    log(
      r.ok ? tr.journalVerifiedTitle : tr.journalBrokenTitle(r.brokenAt),
      r.ok ? tr.journalVerifiedBody : tr.journalBrokenBody,
      r.ok ? 'ok' : 'warn',
    );
    return r;
  }, [log]);

  const reset = useCallback(() => {
    clearTimeout(timerRef.current);
    clearTimeout(cardlessTimerRef.current);
    clearTimeout(nfcTimerRef.current);
    clearTimeout(cashWarningTimerRef.current);
    voiceCmdRef.current?.stop();
    stopSpeech();
    setSpeechState('idle');
    setCashDeadline(null);
    setDispensedNotes(null);
    setNfcStatus('idle');
    setMobileOpen(false);
    dispatch({ type: 'RESET' });
  }, [dispatch]);

  const stopVoiceCommand = useCallback(() => {
    voiceCmdRef.current?.stop();
    setVoiceCmdState('idle');
    setInterimVoiceTranscript('');
  }, []);

  const handleVoiceCommand = useCallback(
    (intent, transcript = '') => {
      const st = stateRef.current;
      const cardSvc = activeCardService();
      if (st.screen === S.RETAINED || st.screen === S.CARD_BLOCKED || cardSvc?.host.snapshot.blocked) {
        announceEvent('voiceCmdLockedOut');
        return;
      }
      if (isVoiceCommandsBlockedOnScreen(st.screen)) {
        announceEvent('voiceCmdPinBlocked');
        return;
      }
      if (!isVoiceCommandsAllowedOnScreen(st.screen)) {
        announceEvent('voiceCmdAuthRequired');
        return;
      }
      const parsed = parseVoiceCommandDetailed(transcript, { screen: st.screen }) || { intent, amountMajor: null };
      const activeIntent = parsed.intent || intent;

      switch (activeIntent) {
        case 'REPEAT':
          speakCurrentPrompt();
          break;
        case 'CHECKING':
          if (st.screen === S.ACCOUNT) chooseOption('CHECKING');
          else announceEvent('voiceCmdNotValidHere');
          break;
        case 'SAVINGS':
          if (st.screen === S.ACCOUNT) chooseOption('SAVINGS');
          else announceEvent('voiceCmdNotValidHere');
          break;
        case 'WITHDRAW': {
          if (st.screen !== S.MENU && st.screen !== S.AMOUNT) {
            announceEvent('voiceCmdNotValidHere');
            break;
          }
          if (parsed.amountMajor != null) {
            const cur = getCurrency(st.currency);
            const major = parsed.amountMajor;
            if (major % cur.step !== 0 || major > cur.dailyLimitMajor) {
              announceEvent(
                'voiceCmdInvalidAmount',
                formatSpokenMoney(cur.step * cur.minorUnit, cur.code, st.lang),
                formatSpokenMoney(cur.dailyLimitMajor * cur.minorUnit, cur.code, st.lang),
              );
              break;
            }
            const amountCents = toMinorUnits(major, cur.code);
            if (st.screen === S.MENU) {
              quickWithdraw(amountCents);
            } else {
              // On S.AMOUNT: select matching preset if available, otherwise return to MENU & open CONFIRM.
              const presetIdx = cur.presets.indexOf(major);
              if (presetIdx !== -1) {
                chooseOption(['a20', 'a50', 'a100', 'a200', 'a500'][presetIdx]);
              } else {
                pressKey('cancel');
                dispatch({ type: 'QUICK_WITHDRAW', amountCents });
              }
            }
            announceEvent('voiceCmdConfirmWithdraw', formatSpokenMoney(amountCents, cur.code, st.lang));
            break;
          }
          if (st.screen === S.MENU) chooseOption('withdraw');
          else speakCurrentPrompt();
          break;
        }
        case 'DEPOSIT':
          if (st.screen === S.MENU) chooseOption('deposit');
          else announceEvent('voiceCmdNotValidHere');
          break;
        case 'BALANCE':
          if (st.screen === S.MENU) chooseOption('balance');
          else announceEvent('voiceCmdNotValidHere');
          break;
        case 'STATEMENT':
          if (st.screen === S.MENU) chooseOption('statement');
          else announceEvent('voiceCmdNotValidHere');
          break;
        case 'BACK':
        case 'CANCEL':
          pressKey('cancel');
          break;
        case 'FINISH':
          if (st.screen === S.MENU || st.screen === S.BALANCE || st.screen === S.STATEMENT || st.screen === S.DEPOSIT_COMPLETE) {
            chooseOption('exit');
          } else {
            pressKey('cancel');
          }
          break;
        case 'LANG_EN':
          setLanguage('en');
          break;
        case 'LANG_ID':
          setLanguage('id');
          break;
        case 'LANG_FR':
          setLanguage('fr');
          break;
        case 'LANG_ES':
          setLanguage('es');
          break;
        default:
          announceEvent('voiceCmdUnrecognized');
          break;
      }
    },
    [activeCardService, announceEvent, chooseOption, dispatch, pressKey, quickWithdraw, setLanguage, speakCurrentPrompt],
  );

  const toggleVoiceCommand = useCallback(() => {
    if (voiceCmdState === 'listening') {
      stopVoiceCommand();
      return;
    }
    const cur = stateRef.current;
    const cardSvc = activeCardService();
    if (cur.screen === S.RETAINED || cur.screen === S.CARD_BLOCKED || cardSvc?.host.snapshot.blocked) {
      announceEvent('voiceCmdLockedOut');
      return;
    }
    if (isVoiceCommandsBlockedOnScreen(cur.screen)) {
      announceEvent('voiceCmdPinBlocked');
      return;
    }
    if (!isVoiceCommandsAllowedOnScreen(cur.screen)) {
      announceEvent('voiceCmdAuthRequired');
      return;
    }
    const session = createVoiceCommandSession({
      lang: cur.lang,
      speechAccent: prefsRef.current.speechAccent,
      screen: cur.screen,
      onState: setVoiceCmdState,
      onTranscript: setLastVoiceTranscript,
      onInterim: setInterimVoiceTranscript,
      onError: () => {
        setVoiceCmdState('idle');
        setInterimVoiceTranscript('');
      },
      onCommand: handleVoiceCommand,
    });
    voiceCmdRef.current = session;
    session.start();
  }, [activeCardService, announceEvent, handleVoiceCommand, prefsRef, stopVoiceCommand, voiceCmdState]);

  const resetDemoData = useCallback(async () => {
    clearTimeout(timerRef.current);
    clearTimeout(cardlessTimerRef.current);
    clearDemoState();
    const fresh = await createServices(null);
    svc.current = fresh;
    const freshCassettes = initialCassettesByCurrency();
    setCassettesByCurrency(freshCassettes);
    setReceipts([]);
    setActiveReceipt(null);
    setLastReceiptRef(null);
    setMobileOpen(false);
    setLastCardlessResult(null);
    setTrace([]);
    setJournal(fresh.journal.entries);
    fresh.journal.subscribe((entries) => {
      setJournal(entries);
      const cardExports = {};
      for (const [id, entry] of Object.entries(fresh.cards)) {
        cardExports[id] = entry.host.exportState();
      }
      saveDemoState({
        cards: cardExports,
        cassettesByCurrency: cassettesRef.current,
        receipts: receiptsRef.current,
        journalEntries: entries,
      });
    });
    await fresh.journal.append('POWER_ON', 'Demo data reset — Secure ATM v2 ready');
    setServices(fresh);
    setLedgerVersion((v) => v + 1);
    dispatch({ type: 'RESET' });
    const tr2 = uiStrings(stateRef.current.lang).tracePhase2;
    log(tr2.demoResetTitle, tr2.demoResetBody, 'info');
  }, [cassettesRef, dispatch, log, receiptsRef]);

  const lastWithdrawalAmount = useMemo(() => {
    const match = receipts.find(
      (r) =>
        (r.txType === 'WITHDRAWAL' || r.txType === 'CARDLESS_WITHDRAWAL') &&
        r.currency === state.currency &&
        r.amountMinor > 0,
    );
    return match ? match.amountMinor : null;
  }, [receipts, state.currency]);

  return {
    ready: !!services,
    state,
    model,
    prefs,
    updatePrefs,
    speakCurrentPrompt,
    announceEvent,
    pauseVoice,
    resumeVoice,
    stopVoice,
    speechState,
    voiceInfo,
    srAnnouncement,
    voiceCmdSupported: isVoiceCommandsSupported(),
    voiceCmdAllowed: isVoiceCommandsAllowedOnScreen(state.screen) && !accountSnapshot?.blocked,
    voiceCmdState,
    lastVoiceTranscript,
    interimVoiceTranscript,
    toggleVoiceCommand,
    stopVoiceCommand,
    handleVoiceCommand,
    cardProfile,
    accountSnapshot,
    currencyLocked,
    cardLocked,
    isOnline,
    nfcStatus,
    simulateNfcFailure,
    simulateCardReadError,
    extendCashTime,
    resetNfcStatus,
    cashDeadline,
    dispensedNotes,
    retractCashNow,
    quickWithdraw,
    lastWithdrawalAmount,
    triggerInactivityTimeout,
    trace,
    journal,
    receipts,
    activeReceipt,
    openReceiptByRef,
    closeReceipt,
    mobileOpen,
    setMobileOpen,
    lastCardlessResult,
    startCardless,
    inspectCardlessToken,
    approveCardlessToken,
    declineCardlessToken,
    attack,
    cassettes,
    cassettesByCurrency,
    setLanguage,
    setCurrency,
    setCardId,
    pressKey,
    pressSlot,
    chooseOption,
    insertCard,
    takeCard,
    takeCash,
    takeReceipt,
    handleSceneClick,
    setSkimmer,
    setPinhole,
    replayAttack,
    bruteForce,
    unblockCard,
    tamperJournal,
    verifyJournal,
    reset,
    resetDemoData,
    clearTrace: () => setTrace([]),
  };
}
