import { describe, expect, it } from 'vitest';
import { createHost, TEST_CARD } from './bank.js';
import { analyzeFaceFrame, evaluateFaceBox } from './face-analysis.js';
import { strings } from './i18n.js';
import { initialState, S, step } from './machine.js';
import { createPinPad } from './pinpad.js';
import { DEFAULT_PREFERENCES, loadPreferences, savePreferences } from './preferences.js';
import { describe as describeScreen } from './screens.js';
import { generateCardKey, generateZoneKey } from './security.js';
import {
  isAuthenticatedScreen,
  isVoiceCommandsAllowedOnScreen,
  parseVoiceCommand,
  parseVoiceCommandDetailed,
  resolveRecognitionLocale,
  selectBestVoiceAlternative,
} from './voice-commands.js';
import { buildContextualAnnouncement, getVoiceEvents } from './voice-scripts.js';

function timerFor(s, extra = {}) {
  return { type: 'TIMER', seq: s.seq, ...extra };
}

describe('Phase 6: card-first flow, card-read retry & pre-auth gating', () => {
  it('handles simulated card read failure with safe retry and cancellation', () => {
    let state = initialState({ lang: 'en', currency: 'USD' });
    let effects;
    ({ state } = step(state, { type: 'CARD_INSERT', method: 'chip' }));
    ({ state } = step(state, timerFor(state)));
    ({ state, effects } = step(state, { type: 'CARD_STATUS', status: 'read_error' }));
    expect(state.screen).toBe(S.CARD_READ_ERROR);
    expect(effects).toContainEqual({ type: 'audit', kind: 'CARD_READ_ERROR', detail: 'Card chip or contactless read failed' });
    expect(describeScreen(state).title).toBe('Card could not be read');

    // Retry reading -> succeeds to LANGUAGE
    ({ state } = step(state, { type: 'OPTION', id: 'retry' }));
    expect(state.screen).toBe(S.READING);
    ({ state } = step(state, timerFor(state)));
    ({ state } = step(state, { type: 'CARD_STATUS', status: 'active' }));
    expect(state.screen).toBe(S.LANGUAGE);
  });

  it('keeps all banking services strictly unreachable before card authentication succeeds', () => {
    const preAuthScreens = [
      S.IDLE,
      S.READING,
      S.CARD_READ_ERROR,
      S.CARD_BLOCKED,
      S.LANGUAGE,
      S.PIN,
      S.VERIFYING,
      S.BIOMETRIC_SIM,
      S.PIN_ERROR,
      S.RETAINED,
    ];
    for (const screen of preAuthScreens) {
      expect(isAuthenticatedScreen(screen)).toBe(false);
      expect(isVoiceCommandsAllowedOnScreen(screen)).toBe(false);
      const base = { ...initialState({ lang: 'en', currency: 'USD' }), screen };
      expect(step(base, { type: 'OPTION', id: 'withdraw' }).state.screen).toBe(screen);
      expect(step(base, { type: 'OPTION', id: 'deposit' }).state.screen).toBe(screen);
      expect(step(base, { type: 'OPTION', id: 'balance' }).state.screen).toBe(screen);
      expect(step(base, { type: 'QUICK_WITHDRAW', amountCents: 10_000 }).state.screen).toBe(screen);
    }
  });
});

describe('Phase 6: mandatory 3-attempt PIN lockout & bypass prevention', () => {
  it('enforces exact 3-attempt limit, ignores empty/incomplete PINs, blocks bypasses, and never exposes PIN digits', async () => {
    const zoneKey = await generateZoneKey();
    const cardKey = await generateCardKey();
    const host = await createHost({ zoneKey, cardKey, pan: TEST_CARD.pan, pin: TEST_CARD.pin });
    const pad = createPinPad(zoneKey);

    let state = initialState({ lang: 'en', currency: 'USD' });
    let effects;
    ({ state } = step(state, { type: 'CARD_INSERT', method: 'chip' }));
    ({ state } = step(state, timerFor(state)));
    ({ state } = step(state, { type: 'CARD_STATUS', status: 'active' }));
    ({ state } = step(state, { type: 'OPTION', id: 'en' }));
    expect(state.screen).toBe(S.PIN);
    expect(state.remaining).toBe(3);

    // Empty and incomplete PIN submissions must NOT count as failed attempts
    ({ state, effects } = step(state, { type: 'KEY', key: 'enter' }));
    expect(state.screen).toBe(S.PIN);
    expect(effects).toEqual([]);
    expect(host.snapshot.failed).toBe(0);

    ({ state } = step(state, { type: 'KEY', key: '1' }));
    ({ state } = step(state, { type: 'KEY', key: '2' }));
    ({ state, effects } = step(state, { type: 'KEY', key: 'enter' }));
    expect(state.screen).toBe(S.PIN);
    expect(effects).toEqual([]);
    expect(host.snapshot.failed).toBe(0);

    // Clear partial digits
    ({ state } = step(state, { type: 'KEY', key: 'clear' }));
    ({ state } = step(state, { type: 'KEY', key: 'clear' }));
    pad.clearAll();

    const submitPin = async (digits) => {
      pad.clearAll();
      for (const d of digits) {
        ({ state } = step(state, { type: 'KEY', key: d }));
        pad.press(d);
      }
      ({ state } = step(state, { type: 'KEY', key: 'enter' }));
      expect(state.screen).toBe(S.VERIFYING);
      const enc = await pad.encrypt(TEST_CARD.pan);
      const res = await host.verifyPin(enc);
      ({ state, effects } = step(state, { type: 'PIN_RESULT', ...res }));
      return res;
    };

    // Attempt 1 (wrong PIN) -> 2 attempts remaining
    const r1 = await submitPin('0000');
    expect(r1).toMatchObject({ ok: false, blocked: false, remaining: 2 });
    expect(state.screen).toBe(S.PIN_ERROR);
    expect(state.remaining).toBe(2);
    const msg1 = buildContextualAnnouncement(state, { stringsMap: strings('en') });
    expect(msg1).toContain('2 attempts remaining');
    expect(msg1).not.toContain(TEST_CARD.pin);
    expect(msg1).not.toContain('0000');

    // Retry -> S.PIN
    ({ state } = step(state, { type: 'OPTION', id: 'retry' }));
    expect(state.screen).toBe(S.PIN);

    // Attempt 2 (wrong PIN) -> 1 attempt remaining
    const r2 = await submitPin('1111');
    expect(r2).toMatchObject({ ok: false, blocked: false, remaining: 1 });
    expect(state.screen).toBe(S.PIN_ERROR);
    expect(state.remaining).toBe(1);
    const msg2 = buildContextualAnnouncement(state, { stringsMap: strings('en') });
    expect(msg2).toContain('one attempt remaining');
    expect(msg2).not.toContain(TEST_CARD.pin);

    // Retry -> S.PIN
    ({ state } = step(state, { type: 'OPTION', id: 'retry' }));
    expect(state.screen).toBe(S.PIN);

    // Attempt 3 (wrong PIN) -> locked out (RETAINED)
    const r3 = await submitPin('9999');
    expect(r3).toMatchObject({ ok: false, blocked: true, remaining: 0 });
    expect(host.snapshot.blocked).toBe(true);
    expect(state.screen).toBe(S.RETAINED);
    expect(state.remaining).toBe(0);
    const msg3 = buildContextualAnnouncement(state, { stringsMap: strings('en') });
    expect(msg3).toContain('locked');
    expect(msg3).not.toContain(TEST_CARD.pin);

    // Bypass prevention: even submitting the CORRECT PIN to the locked host must fail
    pad.clearAll();
    for (const d of TEST_CARD.pin) pad.press(d);
    const lateEnc = await pad.encrypt(TEST_CARD.pan);
    expect(await host.verifyPin(lateEnc)).toEqual({ ok: false, blocked: true, remaining: 0 });

    // Bypass prevention: forcing biometric match when remaining === 0 must NOT authenticate
    const lockedBio = { ...initialState({ lang: 'en' }), screen: S.BIOMETRIC_SIM, remaining: 0 };
    const bioAttempt = step(lockedBio, { type: 'OPTION', id: 'bioMatch' });
    expect(bioAttempt.state.screen).toBe(S.RETAINED);

    // Re-inserting the locked card reports blocked
    expect(host.checkCard()).toEqual({ status: 'blocked' });

    // Operator demo recovery restores clean state
    host.unblock();
    expect(host.snapshot).toMatchObject({ blocked: false, failed: 0 });
    expect(host.checkCard()).toEqual({ status: 'active' });
  });
});

describe('Phase 6: intelligent multilingual voice assistant & safe command gating', () => {
  it('enforces authenticated-only voice command gating and stops on PIN/lockout/end screens', () => {
    expect(isVoiceCommandsAllowedOnScreen(S.IDLE)).toBe(false);
    expect(isVoiceCommandsAllowedOnScreen(S.PIN)).toBe(false);
    expect(isVoiceCommandsAllowedOnScreen(S.BIOMETRIC_SIM)).toBe(false);
    expect(isVoiceCommandsAllowedOnScreen(S.RETAINED)).toBe(false);
    expect(isVoiceCommandsAllowedOnScreen(S.CARD_BLOCKED)).toBe(false);
    expect(isVoiceCommandsAllowedOnScreen(S.NEW_PIN)).toBe(false);
    expect(isVoiceCommandsAllowedOnScreen(S.GOODBYE)).toBe(false);

    expect(isVoiceCommandsAllowedOnScreen(S.ACCOUNT)).toBe(true);
    expect(isVoiceCommandsAllowedOnScreen(S.MENU)).toBe(true);
    expect(isVoiceCommandsAllowedOnScreen(S.AMOUNT)).toBe(true);
    expect(isVoiceCommandsAllowedOnScreen(S.CONFIRM)).toBe(true);
    expect(isVoiceCommandsAllowedOnScreen(S.BALANCE)).toBe(true);
  });

  it('parses natural multilingual commands and spoken withdrawal amounts while rejecting bare digits', () => {
    expect(parseVoiceCommand('I want to withdraw cash')).toBe('WITHDRAW');
    expect(parseVoiceCommand('Show my recent transactions')).toBe('STATEMENT');
    expect(parseVoiceCommand('Change the language to Bahasa Indonesia')).toBe('LANG_ID');
    expect(parseVoiceCommand('Finish my session')).toBe('FINISH');
    expect(parseVoiceCommand('Je veux retirer des espèces')).toBe('WITHDRAW');
    expect(parseVoiceCommand('Quiero consultar mi saldo')).toBe('BALANCE');
    expect(parseVoiceCommand('Tampilkan riwayat transaksi saya')).toBe('STATEMENT');
    expect(parseVoiceCommand('4826')).toBeNull();
    expect(parseVoiceCommand('4 8 2 6')).toBeNull();

    expect(parseVoiceCommandDetailed('Withdraw 500 dollars')).toEqual({ intent: 'WITHDRAW', amountMajor: 500 });
    expect(parseVoiceCommandDetailed('Tarik tunai 500.000 rupiah')).toEqual({ intent: 'WITHDRAW', amountMajor: 500000 });
    expect(parseVoiceCommandDetailed('Retirer 100 euros')).toEqual({ intent: 'WITHDRAW', amountMajor: 100 });
    expect(parseVoiceCommandDetailed('Retirar 200')).toEqual({ intent: 'WITHDRAW', amountMajor: 200 });
    expect(parseVoiceCommandDetailed('Check my balance 500')).toEqual({ intent: 'BALANCE', amountMajor: null });
  });

  it('provides natural Phase 6 event prompts in EN, ID, FR and ES including poor face visibility and amount confirmation', () => {
    for (const lang of ['en', 'id', 'fr', 'es']) {
      const ev = getVoiceEvents(lang);
      expect(ev.bioPoorVisibility.length).toBeGreaterThan(25);
      expect(ev.voiceCmdAuthRequired.length).toBeGreaterThan(20);
      expect(ev.voiceCmdLockedOut.length).toBeGreaterThan(20);
      expect(ev.voiceCmdConfirmWithdraw('500 US Dollars')).toContain('500 US Dollars');
      expect(ev.timeExtended.length).toBeGreaterThan(15);

      const readErrPrompt = buildContextualAnnouncement(
        { ...initialState({ lang }), screen: S.CARD_READ_ERROR },
        { stringsMap: strings(lang) },
      );
      expect(readErrPrompt.length).toBeGreaterThan(20);
    }
  });
});

describe('Phase 6: universal accessibility (visual captions & limited-mobility timer extension)', () => {
  it('persists visualCaptions preference for deaf/hard-of-hearing customers', () => {
    const map = new Map();
    const mem = {
      getItem: (k) => (map.has(k) ? map.get(k) : null),
      setItem: (k, v) => map.set(k, String(v)),
    };
    expect(DEFAULT_PREFERENCES.visualCaptions).toBe(false);
    savePreferences({ visualCaptions: true, highContrast: true }, mem);
    expect(loadPreferences(mem)).toMatchObject({ visualCaptions: true, highContrast: true });
  });

  it('allows extending the cash collection timer once safely without bypassing retraction', () => {
    let state = { ...initialState({ lang: 'en', currency: 'USD' }), screen: S.TAKE_CASH, amountCents: 10_000, timeExtended: false };
    let effects;
    ({ state, effects } = step(state, { type: 'EXTEND_TIME' }));
    expect(state.screen).toBe(S.TAKE_CASH);
    expect(state.timeExtended).toBe(true);
    expect(effects).toContainEqual({ type: 'timeExtended', extraMs: 15_000 });

    // Second extension attempt must be safely ignored
    const second = step(state, { type: 'EXTEND_TIME' });
    expect(second.effects).toEqual([]);
  });
});

describe('Phase 6: live local face framing analyzer (zero false-pass on empty/dark frames)', () => {
  function makeFrame(w, h, painter) {
    const rgba = new Uint8ClampedArray(w * h * 4);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const [r, g, b] = painter(x, y, w, h);
        const idx = (y * w + x) * 4;
        rgba[idx] = r;
        rgba[idx + 1] = g;
        rgba[idx + 2] = b;
        rgba[idx + 3] = 255;
      }
    }
    return rgba;
  }

  it('rejects pitch-dark frames, blank walls, and off-center faces while accepting well-framed faces across skin tones', () => {
    const W = 96;
    const H = 72;

    // 1. Pitch dark / covered camera lens -> too_dark
    const dark = makeFrame(W, H, () => [8, 8, 8]);
    expect(analyzeFaceFrame(dark, W, H)).toMatchObject({ ok: false, reason: 'too_dark' });

    // 2. Empty beige/grey wall (bright, uniform, no face) -> too_flat
    const wall = makeFrame(W, H, () => [165, 162, 158]);
    expect(analyzeFaceFrame(wall, W, H)).toMatchObject({ ok: false, reason: 'too_flat' });

    // 3. Synthetic centered face (light-medium skin tone + eyes/mouth contrast on cool dark background) -> ok
    const centeredFace = makeFrame(W, H, (x, y) => {
      const dx = (x - W * 0.5) / (W * 0.2);
      const dy = (y - H * 0.48) / (H * 0.3);
      if (dx * dx + dy * dy <= 1) {
        // Dark eye bands & mouth feature for realistic internal facial structure
        const isEye = Math.abs(y - H * 0.42) < 3 && (Math.abs(x - W * 0.43) < 4 || Math.abs(x - W * 0.57) < 4);
        const isMouth = Math.abs(y - H * 0.6) < 2 && Math.abs(x - W * 0.5) < 6;
        if (isEye || isMouth) return [55, 42, 36];
        return [198, 150, 122];
      }
      return [45, 58, 72];
    });
    expect(analyzeFaceFrame(centeredFace, W, H)).toMatchObject({ ok: true, reason: 'ok' });

    // 4. Synthetic centered face with deep dark skin tone -> ok (inclusive across skin tones!)
    const deepToneFace = makeFrame(W, H, (x, y) => {
      const dx = (x - W * 0.5) / (W * 0.2);
      const dy = (y - H * 0.48) / (H * 0.3);
      if (dx * dx + dy * dy <= 1) {
        const isEye = Math.abs(y - H * 0.42) < 3 && (Math.abs(x - W * 0.43) < 4 || Math.abs(x - W * 0.57) < 4);
        const isHighlight = Math.abs(y - H * 0.5) < 4 && Math.abs(x - W * 0.5) < 5;
        if (isEye) return [22, 18, 16];
        if (isHighlight) return [122, 86, 66];
        return [88, 60, 44];
      }
      return [175, 185, 195];
    });
    expect(analyzeFaceFrame(deepToneFace, W, H)).toMatchObject({ ok: true, reason: 'ok' });

    // 5. Native FaceDetector box evaluation
    expect(evaluateFaceBox({ x: 180, y: 90, width: 280, height: 300 }, 640, 480)).toEqual({ ok: true, reason: 'ok' });
    expect(evaluateFaceBox({ x: 10, y: 90, width: 140, height: 180 }, 640, 480)).toEqual({ ok: false, reason: 'off_center' });
    expect(evaluateFaceBox({ x: 300, y: 210, width: 40, height: 50 }, 640, 480)).toEqual({ ok: false, reason: 'too_far' });
  });
});

describe('Phase 6: accent-tolerant voice recognition, fuzzy pronunciation & spoken number words', () => {
  it('recognizes accented pronunciations, phonetic variants, and multi-alternative hypotheses safely', () => {
    // Common accent & pronunciation transcriptions across international English & Indonesian
    expect(parseVoiceCommand('with draw cash')).toBe('WITHDRAW');
    expect(parseVoiceCommand('widraw money')).toBe('WITHDRAW');
    expect(parseVoiceCommand('witdraw')).toBe('WITHDRAW');
    expect(parseVoiceCommand('we draw')).toBe('WITHDRAW');
    expect(parseVoiceCommand('tarik tune')).toBe('WITHDRAW');
    expect(parseVoiceCommand('ballance please')).toBe('BALANCE');
    expect(parseVoiceCommand('cek saldo')).toBe('BALANCE');
    expect(parseVoiceCommand('diposit cash')).toBe('DEPOSIT');
    expect(parseVoiceCommand('the posit money')).toBe('DEPOSIT');
    expect(parseVoiceCommand('stetment')).toBe('STATEMENT');
    expect(parseVoiceCommand('mutasy rekening')).toBe('STATEMENT');
    expect(parseVoiceCommand('cansel')).toBe('CANCEL');
    expect(parseVoiceCommand('reapet')).toBe('REPEAT');
    expect(parseVoiceCommand('ulangin')).toBe('REPEAT');

    // Screen-scoped accent disambiguation ("chicken" -> CHECKING only on S.ACCOUNT, never elsewhere)
    expect(parseVoiceCommand('chicken', { screen: S.ACCOUNT })).toBe('CHECKING');
    expect(parseVoiceCommand('chicken', { screen: S.MENU })).toBeNull();

    // Multi-alternative selection picks a valid command even when top-1 hypothesis is noisy
    expect(selectBestVoiceAlternative(['wait raw', 'withdraw cash', 'with draw'])).toMatchObject({
      intent: 'WITHDRAW',
      transcript: 'withdraw cash',
    });

    // Regional accent locale resolution
    expect(resolveRecognitionLocale('en', 'en-NG')).toBe('en-NG');
    expect(resolveRecognitionLocale('en', 'en-SG')).toBe('en-SG');
    expect(resolveRecognitionLocale('id', 'auto')).toBe('id-ID');
  });

  it('extracts spoken number words across EN, ID, FR and ES while rejecting bare spoken PIN digits', () => {
    expect(parseVoiceCommandDetailed('Withdraw one hundred dollars')).toEqual({ intent: 'WITHDRAW', amountMajor: 100 });
    expect(parseVoiceCommandDetailed('Withdraw two hundred fifty')).toEqual({ intent: 'WITHDRAW', amountMajor: 250 });
    expect(parseVoiceCommandDetailed('Tarik tunai lima ratus ribu')).toEqual({ intent: 'WITHDRAW', amountMajor: 500000 });
    expect(parseVoiceCommandDetailed('Tarik seratus ribu')).toEqual({ intent: 'WITHDRAW', amountMajor: 100000 });
    expect(parseVoiceCommandDetailed('Retirer deux cents euros')).toEqual({ intent: 'WITHDRAW', amountMajor: 200 });
    expect(parseVoiceCommandDetailed('Retirar quinientos')).toEqual({ intent: 'WITHDRAW', amountMajor: 500 });

    // Bare digits and bare spoken digits (PIN safety invariant) must ALWAYS return null
    expect(parseVoiceCommandDetailed('4826')).toBeNull();
    expect(parseVoiceCommandDetailed('four eight two six')).toBeNull();
  });
});
