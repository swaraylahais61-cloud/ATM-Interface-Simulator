import { describe, expect, it, vi } from 'vitest';
import { strings } from './i18n.js';
import { initialState, S } from './machine.js';
import { DEFAULT_PREFERENCES, loadPreferences, savePreferences } from './preferences.js';
import {
  createVoiceCommandSession,
  isVoiceCommandsBlockedOnScreen,
  parseVoiceCommand,
} from './voice-commands.js';
import { buildContextualAnnouncement, formatSpokenMoney, getVoiceEvents } from './voice-scripts.js';

describe('Phase 5: context-aware 4-language voice guidance scripts', () => {
  it('generates natural contextual guidance across EN, ID, FR and ES for every ATM state', () => {
    for (const lang of ['en', 'id', 'fr', 'es']) {
      for (const screen of Object.values(S)) {
        const st = {
          ...initialState({ lang, currency: 'IDR' }),
          screen,
          account: 'CHECKING',
          amountCents: 500_000,
          remaining: 2,
          reason: 'INSUFFICIENT_FUNDS',
          data: { available: 15_750_000, ledger: 15_750_000, currency: 'IDR', tokenId: 'QW-99AA-88BB' },
        };
        const text = buildContextualAnnouncement(st, { stringsMap: strings(lang), privacyMode: false });
        expect(text.length).toBeGreaterThan(10);
        expect(text).not.toContain('undefined');
        expect(text).not.toContain('NaN');
        expect(text).not.toContain('QW-99AA-88BB');
        expect(text).not.toContain('4826');
      }
    }
  });

  it('formats spoken money with full localized currency names', () => {
    expect(formatSpokenMoney(500_000, 'IDR', 'en')).toBe('500,000 Indonesian Rupiah');
    expect(formatSpokenMoney(500_000, 'IDR', 'id')).toBe('500.000 Rupiah');
    expect(formatSpokenMoney(10_000, 'USD', 'en')).toBe('100 US Dollars');
    expect(formatSpokenMoney(10_000, 'EUR', 'fr')).toBe('100 euros');
    expect(formatSpokenMoney(10_000, 'EUR', 'es')).toBe('100 euros');
  });

  it('respects privacyMode on balance screens and provides 10-second cash retraction warnings', () => {
    const balState = {
      ...initialState({ lang: 'id', currency: 'IDR' }),
      screen: S.BALANCE,
      account: 'CHECKING',
      data: { available: 15_750_000, ledger: 15_750_000, currency: 'IDR' },
    };
    const privateText = buildContextualAnnouncement(balState, { stringsMap: strings('id'), privacyMode: true });
    expect(privateText).not.toContain('15.750.000');
    expect(privateText.toLowerCase()).toContain('privasi');

    const normalText = buildContextualAnnouncement(balState, { stringsMap: strings('id'), privacyMode: false });
    expect(normalText).toContain('15.750.000 Rupiah');

    expect(getVoiceEvents('en').cashWarning(10)).toContain('10 seconds');
    expect(getVoiceEvents('id').cashWarning(10)).toContain('10 detik');
    expect(getVoiceEvents('fr').cashWarning(10)).toContain('10 secondes');
    expect(getVoiceEvents('es').cashWarning(10)).toContain('10 segundos');
  });
});

describe('Phase 5: optional multilingual voice commands & PIN privacy lockout', () => {
  it('parses natural commands in EN, ID, FR and ES', () => {
    expect(parseVoiceCommand('Withdraw cash')).toBe('WITHDRAW');
    expect(parseVoiceCommand('Tarik tunai')).toBe('WITHDRAW');
    expect(parseVoiceCommand('Check balance')).toBe('BALANCE');
    expect(parseVoiceCommand('Info saldo')).toBe('BALANCE');
    expect(parseVoiceCommand('Repeat instructions')).toBe('REPEAT');
    expect(parseVoiceCommand('Ulangi instruksi')).toBe('REPEAT');
    expect(parseVoiceCommand('Go back')).toBe('BACK');
    expect(parseVoiceCommand('Cancel transaction')).toBe('CANCEL');
    expect(parseVoiceCommand('Choose English')).toBe('LANG_EN');
    expect(parseVoiceCommand('Bahasa Indonesia')).toBe('LANG_ID');
    expect(parseVoiceCommand('Finish')).toBe('FINISH');
    expect(parseVoiceCommand('4 8 2 6')).toBeNull(); // Digits are never accepted as voice commands
  });

  it('blocks voice commands on every PIN entry screen', () => {
    expect(isVoiceCommandsBlockedOnScreen(S.PIN)).toBe(true);
    expect(isVoiceCommandsBlockedOnScreen(S.NEW_PIN)).toBe(true);
    expect(isVoiceCommandsBlockedOnScreen(S.CONFIRM_PIN)).toBe(true);
    expect(isVoiceCommandsBlockedOnScreen(S.MENU)).toBe(false);
    expect(isVoiceCommandsBlockedOnScreen(S.IDLE)).toBe(false);
  });

  it('gracefully handles unsupported SpeechRecognition and invokes parsed command when supported', () => {
    const unsupported = createVoiceCommandSession({ win: {} });
    expect(unsupported.supported).toBe(false);
    expect(unsupported.start()).toBe(false);

    const onCommand = vi.fn();
    let instance;
    class FakeRecognition {
      constructor() {
        instance = this;
      }
      start() {
        this.onstart?.();
      }
      stop() {
        this.onend?.();
      }
    }
    const session = createVoiceCommandSession({
      lang: 'id',
      onCommand,
      win: { SpeechRecognition: FakeRecognition },
    });
    expect(session.supported).toBe(true);
    expect(session.start()).toBe(true);
    instance.onresult({ results: [[{ transcript: 'Tarik tunai' }]] });
    expect(onCommand).toHaveBeenCalledWith('WITHDRAW', 'Tarik tunai');
  });
});

describe('Phase 5: accessibility preferences (reducedMotion & keyboardMode)', () => {
  it('persists reducedMotion and keyboardMode alongside existing accessibility settings', () => {
    const map = new Map();
    const mem = {
      getItem: (k) => (map.has(k) ? map.get(k) : null),
      setItem: (k, v) => map.set(k, String(v)),
    };
    expect(DEFAULT_PREFERENCES.reducedMotion).toBe(false);
    expect(DEFAULT_PREFERENCES.keyboardMode).toBe(false);
    savePreferences({ reducedMotion: true, keyboardMode: true, accessibleMode: true, voiceEnabled: true }, mem);
    expect(loadPreferences(mem)).toMatchObject({
      reducedMotion: true,
      keyboardMode: true,
      accessibleMode: true,
      voiceEnabled: true,
    });
  });
});
