import { describe, expect, it, vi } from 'vitest';
import { createHost, TEST_CARD } from './bank.js';
import { CURRENCIES, toMinorUnits } from './currencies.js';
import { planDispense, takeNotes } from './dispenser.js';
import { initialState, S, step } from './machine.js';
import { normalizePreferences } from './preferences.js';
import { generateArqc, generateCardKey, generateZoneKey } from './security.js';
import {
  buildScreenAnnouncement,
  inspectVoiceAvailability,
  pauseSpeech,
  resumeSpeech,
  resolveSpeechLocale,
  speakText,
  subscribeVoices,
} from './voice.js';

describe('Phase 4: voice guidance reliability, 4 languages & privacy', () => {
  it('supports EN, ID, FR and ES speech locales and detects OS voice availability vs fallback', () => {
    expect(resolveSpeechLocale('fr', 'auto')).toBe('fr-FR');
    expect(resolveSpeechLocale('es', 'auto')).toBe('es-ES');
    expect(resolveSpeechLocale('en', 'fr')).toBe('fr-FR');
    expect(resolveSpeechLocale('en', 'es')).toBe('es-ES');
    expect(normalizePreferences({ voiceLang: 'fr' }).voiceLang).toBe('fr');
    expect(normalizePreferences({ voiceLang: 'es' }).voiceLang).toBe('es');

    const synthWithEnOnly = {
      speak: vi.fn(),
      getVoices: () => [{ name: 'Microsoft David', lang: 'en-US', default: true }],
    };
    const enCheck = inspectVoiceAvailability('en', 'auto', synthWithEnOnly);
    expect(enCheck).toMatchObject({ supported: true, targetLocale: 'en-US', voiceName: 'Microsoft David', fallbackUsed: false });

    const idCheck = inspectVoiceAvailability('id', 'auto', synthWithEnOnly);
    expect(idCheck).toMatchObject({ supported: true, targetLocale: 'id-ID', voiceName: 'Microsoft David', fallbackUsed: true });
  });

  it('supports pause, resume, voiceschanged subscription and utterance state callbacks', () => {
    const pause = vi.fn();
    const resume = vi.fn();
    const speak = vi.fn();
    const cancel = vi.fn();
    const listeners = {};
    const synth = {
      speak,
      cancel,
      pause,
      resume,
      speaking: true,
      paused: false,
      getVoices: () => [{ name: 'Google Bahasa Indonesia', lang: 'id-ID' }],
      addEventListener: (ev, fn) => (listeners[ev] = fn),
      removeEventListener: (ev) => delete listeners[ev],
    };

    expect(pauseSpeech(synth)).toBe(true);
    expect(pause).toHaveBeenCalledTimes(1);
    synth.paused = true;
    expect(resumeSpeech(synth)).toBe(true);
    expect(resume).toHaveBeenCalledTimes(1);

    const onVoices = vi.fn();
    const off = subscribeVoices(onVoices, synth);
    listeners.voiceschanged();
    expect(onVoices).toHaveBeenCalledTimes(1);
    off();
    expect(listeners.voiceschanged).toBeUndefined();

    const states = [];
    class FakeUtterance {
      constructor(text) {
        this.text = text;
      }
    }
    speakText(
      'Silakan ambil uang Anda',
      { enabled: true, appLang: 'id', voiceLang: 'id', rate: 1.0, volume: 0.9, onState: (s) => states.push(s) },
      { synth, UtteranceCtor: FakeUtterance },
    );
    const u = speak.mock.calls[0][0];
    u.onstart();
    u.onpause();
    u.onresume();
    u.onend();
    expect(states).toEqual(['speaking', 'paused', 'speaking', 'idle']);
  });

  it('respects privacyMode and never reads sensitive balances or QR codes aloud', () => {
    const maskedBal = buildScreenAnnouncement(
      { title: 'Account balance (USD)', lines: ['Available: $5,240.50', 'Ledger: $5,240.50'], entry: null },
      { privacyMode: true, screen: 'BALANCE' },
    );
    expect(maskedBal).toBe('Account balance (USD)');
    expect(maskedBal).not.toContain('5,240');

    const qrPrompt = buildScreenAnnouncement(
      { title: 'Scan QR in Mobile Banking', lines: ['$100.00', 'QW-4K8P-9M2X', 'Or enter code'], entry: null },
      { privacyMode: false, screen: 'CARDLESS_QR' },
    );
    expect(qrPrompt).not.toContain('QW-4K8P-9M2X');
  });
});

describe('Phase 4: synchronized cash dispenser & financial accuracy', () => {
  it('plans exact IDR banknotes, holds until collection, debits once on collection, and updates cassettes', async () => {
    const zoneKey = await generateZoneKey();
    const cardKey = await generateCardKey();
    const host = await createHost({ zoneKey, cardKey });
    let cassettes = { ...CURRENCIES.IDR.cassettes };

    const amountMinor = toMinorUnits(350_000, 'IDR');
    const plan = planDispense(350_000, cassettes);
    expect(plan).toEqual({ count: 4, notes: { 100000: 3, 50000: 1 } });

    const before = host.balance('CHECKING', 'IDR');
    const un = '1234ABCD';
    const arqc = await generateArqc(cardKey, { pan: TEST_CARD.pan, amountCents: amountMinor, atc: 1, un, currency: 'IDR' });
    const auth = await host.authorize({ account: 'CHECKING', amountCents: amountMinor, atc: 1, un, arqc, currency: 'IDR' });
    expect(auth.approved).toBe(true);

    // Cash is presented, NOT yet collected -> ledger unchanged, available reflects hold
    expect(host.balance('CHECKING', 'IDR').ledger).toBe(before.ledger);
    expect(host.balance('CHECKING', 'IDR').available).toBe(before.available - amountMinor);

    // User collects cash -> debited exactly once; duplicate complete() returns false
    expect(host.complete(auth.holdId)).toBe(true);
    expect(host.complete(auth.holdId)).toBe(false);
    cassettes = takeNotes(cassettes, plan.notes);
    expect(cassettes[100_000]).toBe(CURRENCIES.IDR.cassettes[100_000] - 3);
    expect(cassettes[50_000]).toBe(CURRENCIES.IDR.cassettes[50_000] - 1);
    expect(host.balance('CHECKING', 'IDR').ledger).toBe(before.ledger - amountMinor);
  });

  it('prevents bypassing PIN authentication via direct menu events on PIN or BIOMETRIC_SIM screens', () => {
    let state = initialState({ lang: 'en', currency: 'USD' });
    ({ state } = step(state, { type: 'CARD_INSERT', method: 'chip' }));
    ({ state } = step(state, { type: 'TIMER', seq: state.seq }));
    ({ state } = step(state, { type: 'CARD_STATUS', status: 'active' }));
    ({ state } = step(state, { type: 'OPTION', id: 'en' }));
    expect(state.screen).toBe(S.PIN);

    // Attempting to bypass PIN with withdraw/account events must fail
    expect(step(state, { type: 'OPTION', id: 'CHECKING' }).state.screen).toBe(S.PIN);
    expect(step(state, { type: 'QUICK_WITHDRAW', amountCents: 10_000 }).state.screen).toBe(S.PIN);

    // Same on BIOMETRIC_SIM
    ({ state } = step(state, { type: 'OPTION', id: 'biometric' }));
    expect(state.screen).toBe(S.BIOMETRIC_SIM);
    expect(step(state, { type: 'OPTION', id: 'withdraw' }).state.screen).toBe(S.BIOMETRIC_SIM);
    expect(step(state, { type: 'OPTION', id: 'CHECKING' }).state.screen).toBe(S.BIOMETRIC_SIM);
  });
});
