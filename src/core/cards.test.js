import { describe, expect, it } from 'vitest';
import { CARD_PROFILES, cardSupportsMethod, DEFAULT_CARD_ID, getCardProfile, maskPan } from './cards.js';
import { initialState, S, step } from './machine.js';

describe('simulated card profiles', () => {
  it('provides chip, contactless-only, traditional insert-only and simulated crypto-linked profiles', () => {
    const ids = CARD_PROFILES.map((c) => c.id);
    expect(ids).toEqual(['emv-chip', 'contactless-tap', 'traditional-bank', 'crypto-linked']);
    expect(getCardProfile(DEFAULT_CARD_ID).id).toBe('emv-chip');
  });

  it('enforces supported entry methods per card profile', () => {
    expect(cardSupportsMethod('emv-chip', 'chip')).toBe(true);
    expect(cardSupportsMethod('emv-chip', 'nfc')).toBe(true);

    expect(cardSupportsMethod('contactless-tap', 'nfc')).toBe(true);
    expect(cardSupportsMethod('contactless-tap', 'chip')).toBe(false);

    expect(cardSupportsMethod('traditional-bank', 'chip')).toBe(true);
    expect(cardSupportsMethod('traditional-bank', 'nfc')).toBe(false);

    expect(cardSupportsMethod('crypto-linked', 'chip')).toBe(true);
    expect(cardSupportsMethod('crypto-linked', 'nfc')).toBe(true);
  });

  it('marks the crypto-linked card clearly as simulated with separate read-only reference holdings', () => {
    const cryptoCard = getCardProfile('crypto-linked');
    expect(cryptoCard.simulatedCrypto).toBe(true);
    expect(Array.isArray(cryptoCard.cryptoReference)).toBe(true);
    expect(cryptoCard.cryptoReference.length).toBeGreaterThan(0);
    // Ensure no private key or seed phrase fields exist on any profile
    for (const profile of CARD_PROFILES) {
      expect(profile).not.toHaveProperty('privateKey');
      expect(profile).not.toHaveProperty('seedPhrase');
      expect(profile).not.toHaveProperty('mnemonic');
    }
  });

  it('masks PANs without exposing middle digits', () => {
    expect(maskPan('4000 1234 5678 4321')).toBe('4000 •••• •••• 4321');
  });

  it('allows switching card profiles while idle and prevents switching mid-session', () => {
    let state = initialState();
    ({ state } = step(state, { type: 'SET_CARD', cardId: 'crypto-linked' }));
    expect(state.cardId).toBe('crypto-linked');

    // Start a session
    ({ state } = step(state, { type: 'CARD_INSERT', method: 'chip' }));
    expect(state.screen).toBe(S.READING);

    // Mid-session card switch must be ignored
    const mid = step(state, { type: 'SET_CARD', cardId: 'traditional-bank' });
    expect(mid.state.cardId).toBe('crypto-linked');
  });
});
