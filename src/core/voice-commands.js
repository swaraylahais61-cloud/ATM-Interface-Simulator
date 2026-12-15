// Optional, opt-in Accent-Tolerant Voice Commands via the browser Web Speech Recognition API.
//
// SECURITY INVARIANTS (Phase 5 + Phase 6):
// - NEVER enabled automatically and NEVER used to capture PINs, passwords, or secrets.
// - Automatically blocked and stopped on any PIN entry, pre-authentication, lockout,
//   or session-termination screen.
// - Explicit allowlist of commands mapped to existing ATM actions only.
// - Financial requests (e.g. "Withdraw one hundred dollars") NEVER auto-deduct: they route
//   to the normal Confirmation screen and require explicit user confirmation.
// - Evaluates multiple SpeechRecognition alternatives (maxAlternatives = 5), normalizes
//   cross-accent pronunciation shifts, and uses bounded Levenshtein fuzzy matching so users
//   with diverse accents (Indonesian, West African, British, Australian, French, Spanish, etc.)
//   are understood reliably.

import { S } from './machine.js';
import { resolveSpeechLocale } from './voice.js';

export const PIN_SCREENS = new Set([S.PIN, S.NEW_PIN, S.CONFIRM_PIN]);

export const AUTHENTICATED_SCREENS = new Set([
  S.ACCOUNT,
  S.MENU,
  S.MORE_MENU,
  S.CURRENCY,
  S.BALANCE,
  S.STATEMENT,
  S.AMOUNT,
  S.OTHER,
  S.CONFIRM,
  S.DEPOSIT,
  S.DEPOSIT_OTHER,
  S.DEPOSIT_CONFIRM,
  S.DEPOSIT_COMPLETE,
  S.DECLINED,
  S.TIMEOUT_WARNING,
  S.TAKE_CASH,
]);

export const SPEECH_ACCENT_OPTIONS = Object.freeze([
  { id: 'auto', label: 'Auto (Follow ATM Language)' },
  { id: 'en-US', label: 'English (US)' },
  { id: 'en-GB', label: 'English (UK)' },
  { id: 'en-NG', label: 'English (West Africa)' },
  { id: 'en-ZA', label: 'English (South Africa)' },
  { id: 'en-SG', label: 'English (Singapore / SE Asia)' },
  { id: 'en-AU', label: 'English (Australia)' },
  { id: 'en-IN', label: 'English (India)' },
  { id: 'id-ID', label: 'Bahasa Indonesia (ID)' },
  { id: 'fr-FR', label: 'Français (FR)' },
  { id: 'es-ES', label: 'Español (ES)' },
  { id: 'es-MX', label: 'Español (LATAM)' },
]);

export const SPEECH_ACCENT_IDS = Object.freeze(SPEECH_ACCENT_OPTIONS.map((o) => o.id));

export function resolveRecognitionLocale(appLang = 'en', speechAccent = 'auto') {
  if (speechAccent && speechAccent !== 'auto' && SPEECH_ACCENT_IDS.includes(speechAccent)) {
    return speechAccent;
  }
  return resolveSpeechLocale(appLang, 'auto');
}

export function getSpeechRecognitionCtor(win = globalThis) {
  return win?.SpeechRecognition || win?.webkitSpeechRecognition || null;
}

export function isVoiceCommandsSupported(win = globalThis) {
  return typeof getSpeechRecognitionCtor(win) === 'function';
}

export function isVoiceCommandsBlockedOnScreen(screen) {
  return PIN_SCREENS.has(screen);
}

export function isAuthenticatedScreen(screen) {
  return AUTHENTICATED_SCREENS.has(screen);
}

/**
 * Phase 6 Card-First Gate:
 * Transaction voice commands are ONLY allowed after card authentication has succeeded,
 * and NEVER on IDLE, READING, PIN, BIOMETRIC_SIM, PIN_ERROR, RETAINED, CARD_BLOCKED,
 * NEW_PIN, CONFIRM_PIN, or GOODBYE screens.
 */
export function isVoiceCommandsAllowedOnScreen(screen) {
  return AUTHENTICATED_SCREENS.has(screen) && !PIN_SCREENS.has(screen);
}

// --- Accent normalization & bounded Levenshtein fuzzy matching ---

export function normalizeAccentText(raw) {
  if (!raw || typeof raw !== 'string') return '';
  return raw
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9\s.,]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

// Collapses common cross-accent phonetic substitutions seen in Web Speech transcripts
// (e.g., th->t/d, ph->f, ck/qu->k, v/w swaps, z->s, doubled letters).
export function phoneticKey(word) {
  return normalizeAccentText(word)
    .replace(/ph/g, 'f')
    .replace(/qu/g, 'k')
    .replace(/ck/g, 'k')
    .replace(/th/g, 't')
    .replace(/dh/g, 'd')
    .replace(/sh/g, 's')
    .replace(/ch/g, 'c')
    .replace(/v/g, 'w')
    .replace(/z/g, 's')
    .replace(/c(?=[eiy])/g, 's')
    .replace(/c/g, 'k')
    .replace(/y/g, 'i')
    .replace(/(.)\1+/g, '$1');
}

export function editDistance(a, b) {
  if (a === b) return 0;
  if (!a.length) return b.length;
  if (!b.length) return a.length;
  const prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  const curr = new Array(b.length + 1);
  for (let i = 1; i <= a.length; i++) {
    curr[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      curr[j] = Math.min(curr[j - 1] + 1, prev[j] + 1, prev[j - 1] + cost);
    }
    for (let j = 0; j <= b.length; j++) prev[j] = curr[j];
  }
  return prev[b.length];
}

// Safety-critical commands (CANCEL, BACK, FINISH) are checked first so phrases like
// "Cancel this transaction" always map to CANCEL rather than STATEMENT.
const COMMAND_RULES = [
  {
    intent: 'CANCEL',
    patterns: [/\bcancel/i, /\bbatal/i, /\bannul/i, /\bstop transaction\b/i, /\babort\b/i],
    fuzzy: ['cancel', 'batal', 'batalkan', 'annuler', 'cancelar'],
  },
  {
    intent: 'BACK',
    patterns: [/\bgo back\b/i, /\bgo beck\b/i, /\bback\b/i, /\bkembali\b/i, /\bretour\b/i, /\batras\b/i, /\bprevious\b/i],
    fuzzy: ['kembali', 'retour', 'atras', 'previous'],
  },
  {
    intent: 'FINISH',
    patterns: [
      /\bfinish/i,
      /\bexit\b/i,
      /\bkeluar\b/i,
      /\bselesai\b/i,
      /\bakhiri\b/i,
      /\bquitter\b/i,
      /\bterminer\b/i,
      /\bsalir\b/i,
      /\bterminar\b/i,
      /\bi am done\b/i,
      /\bi'm done\b/i,
      /\bdone\b/i,
    ],
    fuzzy: ['finish', 'exit', 'keluar', 'selesai', 'akhiri', 'quitter', 'terminer', 'salir', 'terminar'],
  },
  {
    intent: 'REPEAT',
    patterns: [/\brepeat\b/i, /\bulang/i, /\brepet/i, /\bagain\b/i, /\binstruc/i, /\bsay that again\b/i],
    fuzzy: ['repeat', 'ulangi', 'ulang', 'repeter', 'repetir'],
  },
  {
    intent: 'LANG_EN',
    patterns: [/\benglish\b/i, /\binggris\b/i, /\banglais\b/i, /\bingles\b/i],
    fuzzy: ['english', 'inggris', 'anglais', 'ingles'],
  },
  {
    intent: 'LANG_ID',
    patterns: [/\bindonesia/i, /\bbahasa\b/i, /\bindonesien/i],
    fuzzy: ['indonesia', 'indonesian', 'bahasa'],
  },
  {
    intent: 'LANG_FR',
    patterns: [/\bfrench\b/i, /\bfrancais\b/i, /\bprancis\b/i, /\bperancis\b/i, /\bfrances\b/i],
    fuzzy: ['french', 'francais', 'prancis', 'frances'],
  },
  {
    intent: 'LANG_ES',
    patterns: [/\bspanish\b/i, /\bespanol\b/i, /\bspanyol\b/i, /\bespagnol\b/i],
    fuzzy: ['spanish', 'espanol', 'spanyol', 'espagnol'],
  },
  {
    intent: 'WITHDRAW',
    patterns: [
      /\bwithdraw/i,
      /\bwith draw/i,
      /\bwe draw/i,
      /\bwid draw/i,
      /\bget cash\b/i,
      /\btake cash\b/i,
      /\bcash out\b/i,
      /\btake out\b/i,
      /\bget money\b/i,
      /\btarik tunai\b/i,
      /\btarik tune\b/i,
      /\btarik tuna\b/i,
      /\btarik uang\b/i,
      /\bambil uang\b/i,
      /\btarik\b/i,
      /\bretrait\b/i,
      /\bretirer\b/i,
      /\bretirar\b/i,
      /\bsacar dinero\b/i,
      /\bsacar efectivo\b/i,
    ],
    fuzzy: ['withdraw', 'withdrawal', 'tarik', 'tunai', 'retrait', 'retirer', 'retirar'],
  },
  {
    intent: 'DEPOSIT',
    patterns: [
      /\bdeposit/i,
      /\bthe posit\b/i,
      /\bput money\b/i,
      /\badd money\b/i,
      /\bput cash\b/i,
      /\bsetor/i,
      /\bdepot\b/i,
      /\bdeposer\b/i,
      /\bingresar\b/i,
      /\bdepositar\b/i,
    ],
    fuzzy: ['deposit', 'setor', 'setoran', 'depot', 'deposer', 'ingresar', 'depositar'],
  },
  {
    intent: 'BALANCE',
    patterns: [/\bbalance\b/i, /\bcek saldo\b/i, /\binfo saldo\b/i, /\bsaldo\b/i, /\bsolde\b/i, /\bhow much money\b/i],
    fuzzy: ['balance', 'saldo', 'solde'],
  },
  {
    intent: 'STATEMENT',
    patterns: [
      /\bstatement\b/i,
      /\bstate ment\b/i,
      /\bmutasi\b/i,
      /\breleve\b/i,
      /\bextracto\b/i,
      /\bhistory\b/i,
      /\brecent transactions?\b/i,
      /\btransactions\b/i,
      /\briwayat transaksi\b/i,
      /\bmovimientos\b/i,
      /\boperations\b/i,
    ],
    fuzzy: ['statement', 'mutasi', 'releve', 'extracto', 'history', 'movimientos'],
  },
  {
    intent: 'CARDLESS',
    patterns: [/\bcardless\b/i, /\bqr\b/i, /\btanpa kartu\b/i, /\bsans carte\b/i, /\bsin tarjeta\b/i],
    fuzzy: ['cardless'],
  },
  {
    intent: 'CHECKING',
    patterns: [/\bchecking\b/i, /\bcheque\b/i, /\bcurrent account\b/i, /\bgiro\b/i, /\bcourant\b/i, /\bcorriente\b/i],
    fuzzy: ['checking', 'cheque', 'giro', 'courant', 'corriente'],
  },
  {
    intent: 'SAVINGS',
    patterns: [/\bsavings?\b/i, /\btabungan\b/i, /\btabung\b/i, /\bepargne\b/i, /\bahorros?\b/i],
    fuzzy: ['savings', 'saving', 'tabungan', 'epargne', 'ahorro', 'ahorros'],
  },
];

// Screen-scoped accent disambiguation (ONLY active on S.ACCOUNT so common SpeechRecognition
// accent confusions like "chicken" for "checking" never affect other screens).
const ACCOUNT_SCREEN_ALIASES = [
  { intent: 'CHECKING', patterns: [/\bchicken\b/i, /\bcheking\b/i, /\bjiro\b/i, /\bzero\b/i] },
  { intent: 'SAVINGS', patterns: [/\bseven\b/i, /\bsavin\b/i, /\bservings?\b/i] },
];

// --- Multilingual Spoken Number Words (EN / ID / FR / ES) ---

const WORD_UNITS = {
  // English
  one: 1, a: 1, two: 2, to: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9,
  ten: 10, twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90,
  // Bahasa Indonesia
  satu: 1, se: 1, dua: 2, tiga: 3, empat: 4, lima: 5, enam: 6, tujuh: 7, delapan: 8, sembilan: 9,
  sepuluh: 10,
  // French
  un: 1, une: 1, deux: 2, trois: 3, quatre: 4, cinq: 5, dix: 10, vingt: 20, trente: 30, quarante: 40, cinquante: 50,
  // Spanish
  uno: 1, dos: 2, tres: 3, cuatro: 4, cinco: 5, diez: 10, veinte: 20, treinta: 30, cuarenta: 40, cincuenta: 50,
  cien: 100, ciento: 100, doscientos: 200, trescientos: 300, cuatrocientos: 400, quinientos: 500,
};

const WORD_MULTIPLIERS = {
  // English
  hundred: 100,
  thousand: 1000,
  million: 1_000_000,
  // Bahasa Indonesia
  puluh: 10,
  ratus: 100,
  seratus: 100,
  ribu: 1000,
  seribu: 1000,
  juta: 1_000_000,
  sejuta: 1_000_000,
  // French
  cent: 100,
  cents: 100,
  mille: 1000,
  // Spanish
  mil: 1000,
};

function parseSpokenNumberWords(normalizedText) {
  const tokens = normalizedText.split(/\s+/).filter(Boolean);
  let total = 0;
  let current = 0;
  let foundAny = false;

  for (const tok of tokens) {
    if (tok === 'seratus') {
      current += 100;
      foundAny = true;
    } else if (tok === 'seribu') {
      total += (current || 1) * 1000;
      current = 0;
      foundAny = true;
    } else if (tok === 'sejuta') {
      total += (current || 1) * 1_000_000;
      current = 0;
      foundAny = true;
    } else if (tok in WORD_UNITS) {
      // Avoid treating stray English article "a" as "1" unless followed by hundred/thousand
      if (tok === 'a' || tok === 'to') {
        const nextIdx = tokens.indexOf(tok) + 1;
        const nextTok = tokens[nextIdx];
        if (!nextTok || !(nextTok in WORD_MULTIPLIERS)) continue;
      }
      current += WORD_UNITS[tok];
      foundAny = true;
    } else if (tok in WORD_MULTIPLIERS) {
      const mult = WORD_MULTIPLIERS[tok];
      if (mult === 10 || mult === 100) {
        current = (current || 1) * mult;
      } else {
        total += (current || 1) * mult;
        current = 0;
      }
      foundAny = true;
    } else if (foundAny && (tok === 'and' || tok === 'et' || tok === 'y')) {
      continue;
    }
  }

  const val = total + current;
  return foundAny && Number.isSafeInteger(val) && val > 0 ? val : null;
}

function extractSpokenAmountMajor(text) {
  // 1. Numeric digits with optional thousand separators (e.g. "500", "500,000", "500.000", "1 000")
  const m = text.match(/(?:^|\s)(\d{1,3}(?:[.,\s]\d{3})+|\d+)(?:\s|$)/);
  if (m) {
    const cleaned = m[1].replace(/[.,\s]/g, '');
    const val = Number(cleaned);
    if (Number.isSafeInteger(val) && val > 0) return val;
  }
  // 2. Spoken number words across EN / ID / FR / ES (e.g., "one hundred", "lima ratus ribu", "quinientos")
  return parseSpokenNumberWords(normalizeAccentText(text));
}

function matchFuzzyToken(tokens, keywords) {
  for (const tok of tokens) {
    if (tok.length < 4) continue;
    const tokPhon = phoneticKey(tok);
    for (const kw of keywords) {
      if (kw.length < 4) continue;
      const kwPhon = phoneticKey(kw);
      const maxDist = kw.length >= 6 ? 2 : 1;
      if (tok === kw || tokPhon === kwPhon) return true;
      if (Math.abs(tok.length - kw.length) <= maxDist && editDistance(tok, kw) <= maxDist) return true;
      if (Math.abs(tokPhon.length - kwPhon.length) <= 1 && editDistance(tokPhon, kwPhon) <= 1) return true;
    }
  }
  return false;
}

/**
 * Parses a spoken transcript into a safe, allowlisted ATM intent string.
 * Supports accent normalization and bounded fuzzy pronunciation matching.
 * Bare digits (like spoken PINs) are NEVER accepted.
 */
export function parseVoiceCommand(transcript, { screen = null } = {}) {
  if (!transcript || typeof transcript !== 'string') return null;
  const normalized = normalizeAccentText(transcript);
  if (!normalized) return null;

  // Reject bare digit strings outright (PIN safety invariant)
  if (/^[\d\s.,]+$/.test(normalized)) return null;

  // Pass 1: Direct / multi-word phrase match (preserves safety priority: CANCEL > BACK > FINISH > ...)
  for (const rule of COMMAND_RULES) {
    if (rule.patterns.some((re) => re.test(normalized))) {
      return rule.intent;
    }
  }

  // Pass 2: Screen-specific accent aliases (only on S.ACCOUNT)
  if (screen === S.ACCOUNT) {
    for (const alias of ACCOUNT_SCREEN_ALIASES) {
      if (alias.patterns.some((re) => re.test(normalized))) {
        return alias.intent;
      }
    }
  }

  // Pass 3: Bounded phonetic + Levenshtein fuzzy match across accent variations
  const tokens = normalized.split(/\s+/).filter((t) => /^[a-z]+$/.test(t));
  if (!tokens.length) return null;
  for (const rule of COMMAND_RULES) {
    if (rule.fuzzy?.length && matchFuzzyToken(tokens, rule.fuzzy)) {
      return rule.intent;
    }
  }

  return null;
}

/**
 * Extended Phase 6 parser returning `{ intent, amountMajor }`.
 * Amount extraction ONLY applies to explicit WITHDRAW or DEPOSIT intents and
 * must ALWAYS go through visual/accessible confirmation (never auto-executed).
 */
export function parseVoiceCommandDetailed(transcript, options = {}) {
  const intent = parseVoiceCommand(transcript, options);
  if (!intent) return null;
  const amountMajor = intent === 'WITHDRAW' || intent === 'DEPOSIT' ? extractSpokenAmountMajor(transcript) : null;
  return { intent, amountMajor };
}

/**
 * Evaluates all SpeechRecognition alternative hypotheses (`maxAlternatives = 5`) and returns
 * the first hypothesis that matches a valid allowlisted ATM intent (preferring exact matches).
 */
export function selectBestVoiceAlternative(alternatives, options = {}) {
  if (!Array.isArray(alternatives) || !alternatives.length) {
    return { intent: null, transcript: '', amountMajor: null };
  }
  const cleanAlts = alternatives
    .map((a) => (typeof a === 'string' ? a : a?.transcript || '').trim())
    .filter(Boolean);
  if (!cleanAlts.length) return { intent: null, transcript: '', amountMajor: null };

  for (const text of cleanAlts) {
    const detailed = parseVoiceCommandDetailed(text, options);
    if (detailed?.intent) {
      return { intent: detailed.intent, transcript: text, amountMajor: detailed.amountMajor };
    }
  }
  return { intent: null, transcript: cleanAlts[0], amountMajor: null };
}

export function createVoiceCommandSession({
  lang = 'en',
  speechAccent = 'auto',
  screen = null,
  onCommand,
  onTranscript,
  onInterim,
  onState,
  onError,
  win = globalThis,
}) {
  const Ctor = getSpeechRecognitionCtor(win);
  if (typeof Ctor !== 'function') {
    return {
      supported: false,
      start: () => false,
      stop: () => {},
    };
  }

  const recognition = new Ctor();
  const locale = resolveRecognitionLocale(lang, speechAccent);
  recognition.lang = locale;
  recognition.continuous = false;
  recognition.interimResults = true;
  recognition.maxAlternatives = 5;

  recognition.onstart = () => onState?.('listening');
  recognition.onend = () => onState?.('idle');
  recognition.onerror = (ev) => {
    onState?.('idle');
    onError?.(ev?.error || 'unknown');
  };
  recognition.onresult = (ev) => {
    const resList = ev?.results;
    if (!resList || !resList.length) return;
    const latest = resList[resList.length - 1];
    const alts = [];
    for (let i = 0; i < latest.length; i++) {
      if (latest[i]?.transcript) alts.push(latest[i].transcript);
    }
    const primary = alts[0] || '';
    // Support both standard SpeechRecognitionResult (isFinal boolean) and test mocks (isFinal undefined)
    if (latest.isFinal === false) {
      onInterim?.(primary);
      return;
    }
    const best = selectBestVoiceAlternative(alts, { screen });
    onInterim?.('');
    onTranscript?.(best.transcript || primary);
    onCommand?.(best.intent, best.transcript || primary);
  };

  return {
    supported: true,
    start() {
      try {
        recognition.lang = resolveRecognitionLocale(lang, speechAccent);
        recognition.start();
        return true;
      } catch {
        onState?.('idle');
        return false;
      }
    },
    stop() {
      try {
        recognition.stop();
      } catch {
        // Ignore stop errors when already inactive.
      }
      onState?.('idle');
    },
  };
}
