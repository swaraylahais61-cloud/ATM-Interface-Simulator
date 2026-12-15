import { describe, expect, it } from 'vitest';
import { createHost } from './bank.js';
import { cardSupportsMethod } from './cards.js';
import { initialState, S, stageForScreen, step } from './machine.js';
import { DEFAULT_PREFERENCES, loadPreferences, savePreferences } from './preferences.js';
import { describe as describeScreen } from './screens.js';
import { generateCardKey, generateZoneKey } from './security.js';

function timerFor(s, extra = {}) {
  return { type: 'TIMER', seq: s.seq, ...extra };
}

function toMenu({ lang = 'id', currency = 'IDR', method = 'chip' } = {}) {
  let state = initialState({ lang, currency });
  ({ state } = step(state, { type: 'CARD_INSERT', method }));
  ({ state } = step(state, timerFor(state)));
  ({ state } = step(state, { type: 'CARD_STATUS', status: 'active' }));
  ({ state } = step(state, { type: 'OPTION', id: lang }));
  for (const d of '4826') ({ state } = step(state, { type: 'KEY', key: d }));
  ({ state } = step(state, { type: 'KEY', key: 'enter' }));
  ({ state } = step(state, { type: 'PIN_RESULT', ok: true, remaining: 3 }));
  ({ state } = step(state, { type: 'OPTION', id: 'CHECKING' }));
  return state;
}

describe('Phase 3: session cleanup & persistent terminal reset', () => {
  it('clears sensitive customer session fields upon card removal while keeping language and currency', () => {
    let state = toMenu({ lang: 'id', currency: 'IDR', method: 'chip' });
    ({ state } = step(state, { type: 'OPTION', id: 'balance' }));
    ({ state } = step(state, { type: 'DATA', data: { available: 15_750_000, ledger: 15_750_000, currency: 'IDR' } }));
    expect(state.data).not.toBeNull();

    // Exit -> EJECT -> TAKE_CARD -> CARD_TAKEN -> GOODBYE -> IDLE
    ({ state } = step(state, { type: 'OPTION', id: 'exit' }));
    expect(state.screen).toBe(S.EJECT);
    ({ state } = step(state, timerFor(state)));
    expect(state.screen).toBe(S.TAKE_CARD);
    ({ state } = step(state, { type: 'CARD_TAKEN' }));
    expect(state.screen).toBe(S.GOODBYE);
    ({ state } = step(state, timerFor(state)));

    expect(state.screen).toBe(S.IDLE);
    // Sensitive customer session data must be completely wiped
    expect(state.account).toBeNull();
    expect(state.data).toBeNull();
    expect(state.amountCents).toBe(0);
    expect(state.pinLength).toBe(0);
    expect(state.method).toBeNull();
    // Terminal preferences remain intact
    expect(state.lang).toBe('id');
    expect(state.currency).toBe('IDR');
  });
});

describe('Phase 3: uncollected cash protection & duplicate prevention', () => {
  it('reverses hold with a retraction reference on timeout or RETRACT_NOW and ignores late collection', async () => {
    const zoneKey = await generateZoneKey();
    const cardKey = await generateCardKey();
    const host = await createHost({ zoneKey, cardKey });
    const before = host.balance('CHECKING', 'USD');

    let state = toMenu({ lang: 'en', currency: 'USD', method: 'nfc' });
    ({ state } = step(state, { type: 'QUICK_WITHDRAW', amountCents: 10_000 }));
    expect(state.screen).toBe(S.CONFIRM);
    ({ state } = step(state, { type: 'OPTION', id: 'noReceipt' }));
    expect(state.screen).toBe(S.AUTHORIZING);

    const hold = host.authorizeCardless({ account: 'CHECKING', amountCents: 10_000, currency: 'USD', tokenId: 'T1' });
    expect(hold.approved).toBe(true);
    expect(host.balance('CHECKING', 'USD').available).toBe(before.available - 10_000);

    ({ state } = step(state, { type: 'AUTH_RESULT', approved: true }));
    expect(state.screen).toBe(S.DISPENSING);
    let effects;
    ({ state, effects } = step(state, timerFor(state)));
    expect(state.screen).toBe(S.TAKE_CASH);
    expect(effects).toContainEqual({ type: 'cashPresented' });

    // Simulate uncollected cash retraction with explicit reference
    ({ state, effects } = step(state, { type: 'RETRACT_NOW', ref: 'RET-20261215-AA11BB' }));
    expect(state.screen).toBe(S.CASH_RETRACTED);
    expect(state.retractionRef).toBe('RET-20261215-AA11BB');
    expect(effects).toContainEqual({ type: 'reverse' });
    expect(effects).toContainEqual({ type: 'hw', cmd: 'retractCash' });
    expect(describeScreen(state).lines.join(' ')).toContain('RET-20261215-AA11BB');

    host.reverse(hold.holdId);
    expect(host.balance('CHECKING', 'USD')).toEqual(before);

    // Late CASH_TAKEN click after retraction must be ignored (no duplicate debit!)
    const late = step(state, { type: 'CASH_TAKEN' });
    expect(late.state.screen).toBe(S.CASH_RETRACTED);
    expect(late.effects).toEqual([]);
  });

  it('prevents repeated CASH_TAKEN collection after successful cash collection', () => {
    let state = toMenu({ lang: 'en', currency: 'USD', method: 'nfc' });
    ({ state } = step(state, { type: 'OPTION', id: 'fast' }));
    ({ state } = step(state, { type: 'OPTION', id: 'noReceipt' }));
    ({ state } = step(state, { type: 'AUTH_RESULT', approved: true }));
    ({ state } = step(state, timerFor(state)));
    expect(state.screen).toBe(S.TAKE_CASH);

    const first = step(state, { type: 'CASH_TAKEN' });
    expect(first.state.screen).toBe(S.GOODBYE);
    expect(first.effects).toContainEqual({ type: 'complete' });

    // Repeated CASH_TAKEN must do nothing
    const second = step(first.state, { type: 'CASH_TAKEN' });
    expect(second.state.screen).toBe(S.GOODBYE);
    expect(second.effects).toEqual([]);
  });
});

describe('Phase 3: contactless compatibility, privacy, biometric demo & progress stepper', () => {
  it('distinguishes contactless-supported and chip-only card profiles', () => {
    expect(cardSupportsMethod('emv-chip', 'nfc')).toBe(true);
    expect(cardSupportsMethod('contactless-tap', 'nfc')).toBe(true);
    expect(cardSupportsMethod('traditional-bank', 'nfc')).toBe(false);
    expect(cardSupportsMethod('traditional-bank', 'chip')).toBe(true);
  });

  it('supports optional educational biometric simulation with safe fallback to PIN', () => {
    let state = initialState({ lang: 'id', currency: 'IDR' });
    ({ state } = step(state, { type: 'CARD_INSERT', method: 'nfc' }));
    ({ state } = step(state, timerFor(state)));
    ({ state } = step(state, { type: 'CARD_STATUS', status: 'active' }));
    ({ state } = step(state, { type: 'OPTION', id: 'id' }));
    expect(state.screen).toBe(S.PIN);
    // PIN screen includes privacy reminder and optional biometric button
    const pinView = describeScreen(state);
    expect(pinView.lines[1]).toBe('Tutup keypad dengan tangan Anda');
    expect(pinView.options.some((o) => o.id === 'biometric')).toBe(true);

    // Enter simulated biometric screen
    ({ state } = step(state, { type: 'OPTION', id: 'biometric' }));
    expect(state.screen).toBe(S.BIOMETRIC_SIM);
    expect(describeScreen(state).title).toBe('Simulasi Biometrik Edukasi');

    // Simulate mismatch -> safe fallback to PIN
    let effects;
    ({ state, effects } = step(state, { type: 'OPTION', id: 'bioFail' }));
    expect(state.screen).toBe(S.PIN);
    expect(effects).toContainEqual({ type: 'biometricLog', matched: false });

    // Enter again and simulate match -> proceeds to S.ACCOUNT
    ({ state } = step(state, { type: 'OPTION', id: 'biometric' }));
    ({ state, effects } = step(state, { type: 'OPTION', id: 'bioMatch' }));
    expect(state.screen).toBe(S.ACCOUNT);
    expect(effects).toContainEqual({ type: 'biometricLog', matched: true });
  });

  it('persists privacyMode alongside accessibility preferences', () => {
    const map = new Map();
    const mem = {
      getItem: (k) => (map.has(k) ? map.get(k) : null),
      setItem: (k, v) => map.set(k, String(v)),
    };
    expect(DEFAULT_PREFERENCES.privacyMode).toBe(false);
    savePreferences({ privacyMode: true, accessibleMode: true, highContrast: true }, mem);
    expect(loadPreferences(mem)).toMatchObject({
      privacyMode: true,
      accessibleMode: true,
      highContrast: true,
    });
  });

  it('maps transaction stages cleanly from idle through completion', () => {
    expect(stageForScreen(S.IDLE)).toBe(-1);
    expect(stageForScreen(S.READING)).toBe(0);
    expect(stageForScreen(S.PIN)).toBe(1);
    expect(stageForScreen(S.BIOMETRIC_SIM)).toBe(1);
    expect(stageForScreen(S.MENU)).toBe(2);
    expect(stageForScreen(S.CONFIRM)).toBe(3);
    expect(stageForScreen(S.TAKE_CASH)).toBe(3);
    expect(stageForScreen(S.GOODBYE)).toBe(4);
    expect(stageForScreen(S.CASH_RETRACTED)).toBe(4);
  });
});
