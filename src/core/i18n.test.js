import { describe, expect, it } from 'vitest';
import { getChapters } from '../app/chapters.js';
import { LANGUAGES, STRINGS, strings, translateTxDesc } from './i18n.js';
import { UI_STRINGS, uiStrings } from './i18n-ui.js';
import { initialState, S, step } from './machine.js';
import { describe as describeScreen } from './screens.js';

function collectKeys(obj, prefix = '') {
  const out = [];
  for (const [k, v] of Object.entries(obj)) {
    const path = prefix ? `${prefix}.${k}` : k;
    if (v && typeof v === 'object' && !Array.isArray(v)) {
      out.push(...collectKeys(v, path));
    } else {
      out.push(path);
    }
  }
  return out;
}

describe('i18n language registry & Bahasa Indonesia support', () => {
  it('preserves existing languages and includes Bahasa Indonesia', () => {
    const ids = LANGUAGES.map((l) => l.id);
    expect(ids).toEqual(['en', 'fr', 'es', 'id']);
    expect(LANGUAGES.find((l) => l.id === 'id').label).toBe('Bahasa Indonesia');
  });

  it('provides complete ATM screen translations for every supported language', () => {
    const enKeys = collectKeys(STRINGS.en);
    for (const lang of ['fr', 'es', 'id']) {
      const langKeys = collectKeys(STRINGS[lang]);
      expect(langKeys).toEqual(enKeys);
    }
  });

  it('provides complete UI, walkthrough, attack lab, inspector and journal translations for Bahasa Indonesia', () => {
    const enKeys = collectKeys(UI_STRINGS.en);
    const idKeys = collectKeys(UI_STRINGS.id);
    expect(idKeys).toEqual(enKeys);
    for (const lang of ['fr', 'es']) {
      expect(collectKeys(UI_STRINGS[lang])).toEqual(enKeys);
    }
  });

  it('uses natural, professional Indonesian copy across ATM screens and UI', () => {
    const t = strings('id');
    const ui = uiStrings('id');

    expect(t.welcome).toBe('Selamat Datang di Secure Bank');
    expect(t.withdraw).toBe('Tarik tunai');
    expect(t.deposit).toBe('Setor tunai');
    expect(t.balance).toBe('Info saldo');
    expect(t.statement).toBe('Mutasi rekening');
    expect(t.INSUFFICIENT_FUNDS).toBe('Saldo tidak mencukupi');
    expect(t.triesLeft(1)).toBe('Sisa 1 kesempatan');
    expect(t.triesLeft(2)).toBe('Sisa 2 kesempatan');
    expect(t.fast('Rp 500.000')).toBe('Tarik cepat Rp 500.000');
    expect(translateTxDesc('id', 'ATM WITHDRAWAL')).toBe('Tarik Tunai ATM');
    expect(translateTxDesc('id', 'ATM DEPOSIT')).toBe('Setor Tunai ATM');

    expect(ui.topBar.modes.tour).toBe('Panduan 3D');
    expect(ui.topBar.modes.use).toBe('Gunakan ATM');
    expect(ui.topBar.modes.attack).toBe('Lab Serangan');
    expect(ui.journal.verifiedAll(5)).toContain('5');
    expect(ui.journal.brokenAt(2)).toContain('#2');
  });

  it('renders localized walkthrough chapters in Bahasa Indonesia with selected currency', () => {
    const chapters = getChapters('id', 'IDR');
    expect(chapters).toHaveLength(9);
    expect(chapters[0].title).toBe('Mesin yang dirancang untuk ruang publik');
    const cashChapter = chapters.find((c) => c.id === 'cash');
    expect(cashChapter.screen.title).toBe('Silakan ambil uang Anda');
    expect(cashChapter.screen.lines[0]).toContain('Rp');
    expect(cashChapter.screen.lines[0]).toContain('500.000');
  });

  it('allows selecting Bahasa Indonesia on the ATM language screen and preserves it across sessions', () => {
    let state = initialState();
    ({ state } = step(state, { type: 'CARD_INSERT', method: 'nfc' }));
    ({ state } = step(state, { type: 'TIMER', seq: state.seq }));
    ({ state } = step(state, { type: 'CARD_STATUS', status: 'active' }));
    expect(state.screen).toBe(S.LANGUAGE);

    const langScreen = describeScreen(state);
    expect(langScreen.options.map((o) => o.id)).toEqual(['en', 'fr', 'es', 'id']);
    expect(langScreen.options.find((o) => o.id === 'id').label).toBe('Bahasa Indonesia');

    ({ state } = step(state, { type: 'OPTION', id: 'id' }));
    expect(state.lang).toBe('id');
    expect(state.screen).toBe(S.PIN);
    expect(describeScreen(state).title).toBe('Masukkan PIN Anda');

    // End session and return to IDLE — Bahasa Indonesia must be preserved.
    ({ state } = step(state, { type: 'KEY', key: 'cancel' }));
    expect(state.screen).toBe(S.GOODBYE);
    expect(describeScreen(state).title).toBe('Terima kasih telah bertransaksi');
    ({ state } = step(state, { type: 'TIMER', seq: state.seq }));
    expect(state.screen).toBe(S.IDLE);
    expect(state.lang).toBe('id');
    expect(describeScreen(state).title).toBe('Selamat Datang di Secure Bank');
  });

  it('switches language dynamically via SET_LANGUAGE and keeps it across RESET', () => {
    let state = initialState();
    ({ state } = step(state, { type: 'SET_LANGUAGE', lang: 'id' }));
    expect(state.lang).toBe('id');
    ({ state } = step(state, { type: 'RESET' }));
    expect(state.lang).toBe('id');
  });

  it('renders every ATM screen state cleanly across all languages without undefined text or NaN', () => {
    for (const lang of ['en', 'fr', 'es', 'id']) {
      for (const screen of Object.values(S)) {
        const sample = {
          ...initialState({ lang, currency: 'IDR' }),
          screen,
          account: 'CHECKING',
          amountCents: 500_000,
          entry: '500000',
          reason: 'INSUFFICIENT_FUNDS',
          data:
            screen === S.STATEMENT
              ? [{ date: '2026-12-15', desc: 'ATM DEPOSIT', amount: 500_000, currency: 'IDR' }]
              : screen === S.DEPOSIT_COMPLETE
                ? { balance: 16_250_000, currency: 'IDR' }
                : { available: 15_750_000, ledger: 15_750_000, currency: 'IDR' },
        };
        const model = describeScreen(sample);
        expect(model.title).toBeTruthy();
        expect(model.title).not.toContain('undefined');
        expect(model.title).not.toContain('NaN');
        for (const line of model.lines) {
          expect(line).not.toContain('undefined');
          expect(line).not.toContain('NaN');
          expect(line).not.toContain('$');
        }
        for (const opt of model.options) {
          expect(opt.label).toBeTruthy();
          expect(opt.label).not.toContain('undefined');
          expect(opt.label).not.toContain('NaN');
        }
      }
    }
  });
});
