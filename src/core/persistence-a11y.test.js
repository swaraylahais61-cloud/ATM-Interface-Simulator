import { describe, expect, it, vi } from 'vitest';
import { createHost, TEST_CARD } from './bank.js';
import { initialCassettesByCurrency } from './currencies.js';
import { createJournal } from './journal.js';
import {
  DEFAULT_PREFERENCES,
  loadPreferences,
  normalizePreferences,
  savePreferences,
} from './preferences.js';
import { createReceipt } from './receipts.js';
import { generateArqc, generateCardKey, generateZoneKey } from './security.js';
import {
  clearDemoState,
  DEMO_STORAGE_KEY,
  loadDemoState,
  saveDemoState,
  serializeDemoState,
} from './storage.js';
import { buildScreenAnnouncement, resolveSpeechLocale, speakText } from './voice.js';

function createMemoryStorage() {
  const map = new Map();
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => map.set(k, String(v)),
    removeItem: (k) => map.delete(k),
  };
}

describe('local persistence & secret exclusion', () => {
  it('persists balances, multi-currency history, receipts and journal across host reloads', async () => {
    const mem = createMemoryStorage();
    const zoneKey = await generateZoneKey();
    const cardKey = await generateCardKey();
    const host1 = await createHost({ zoneKey, cardKey });
    const journal1 = createJournal();

    // Perform an IDR deposit
    const un = 'AA11BB22';
    const arqc = await generateArqc(cardKey, {
      pan: TEST_CARD.pan,
      amountCents: 1_000_000,
      atc: 1,
      un,
      currency: 'IDR',
      txType: 'DEPOSIT',
    });
    const res = await host1.deposit({
      account: 'CHECKING',
      amountCents: 1_000_000,
      atc: 1,
      un,
      arqc,
      currency: 'IDR',
    });
    expect(res.approved).toBe(true);

    const receipt = createReceipt({
      txType: 'DEPOSIT',
      amountMinor: 1_000_000,
      currency: 'IDR',
      account: 'CHECKING',
      pan: TEST_CARD.pan,
      balanceAfterMinor: res.balance,
    });
    await journal1.append('CASH_DEPOSITED', 'Rp 1.000.000', { receiptRef: receipt.ref });

    const saved = saveDemoState(
      {
        cards: { 'emv-chip': host1.exportState() },
        cassettesByCurrency: initialCassettesByCurrency(),
        receipts: [receipt],
        journalEntries: journal1.entries,
      },
      mem,
    );
    expect(saved).toBe(true);

    // Ensure no PINs, hashes, salts or keys exist in stored JSON
    const rawJson = mem.getItem(DEMO_STORAGE_KEY);
    expect(rawJson).not.toContain('4826');
    expect(rawJson).not.toContain('pinHash');
    expect(rawJson).not.toContain('salt');
    expect(rawJson).not.toContain('authSecret');

    // Hydrate a brand new host & journal from persisted state (simulating page reload)
    const loaded = loadDemoState(mem);
    expect(loaded).not.toBeNull();
    const host2 = await createHost({
      zoneKey: await generateZoneKey(),
      cardKey: await generateCardKey(),
      persisted: loaded.cards['emv-chip'],
    });
    const journal2 = createJournal(loaded.journalEntries);

    expect(host2.balance('CHECKING', 'IDR').ledger).toBe(16_750_000);
    expect(host2.balance('CHECKING', 'USD').ledger).toBe(524_050); // Currency separation preserved!
    expect(host2.statement('CHECKING', 'IDR')[0]).toMatchObject({ desc: 'ATM DEPOSIT', currency: 'IDR' });
    expect(loaded.receipts[0].ref).toBe(receipt.ref);
    expect(await journal2.verify()).toEqual({ ok: true, brokenAt: null });

    // Clear demo data cleanly
    expect(clearDemoState(mem)).toBe(true);
    expect(loadDemoState(mem)).toBeNull();
  });

  it('strips unexpected secrets during serialization', () => {
    const out = serializeDemoState({
      cards: {
        'emv-chip': {
          lastAtc: 2,
          pin: '4826',
          pinHash: 'HASH',
          salt: 'SALT',
          ledgers: {},
          activityLog: { CHECKING: [], SAVINGS: [] },
        },
      },
      receipts: [],
      journalEntries: [],
    });
    expect(out.cards['emv-chip']).not.toHaveProperty('pin');
    expect(out.cards['emv-chip']).not.toHaveProperty('pinHash');
    expect(out.cards['emv-chip']).not.toHaveProperty('salt');
  });
});

describe('accessibility settings & voice guidance', () => {
  it('defaults to non-intrusive settings and persists normalized preferences', () => {
    const mem = createMemoryStorage();
    expect(loadPreferences(mem)).toEqual(DEFAULT_PREFERENCES);
    expect(DEFAULT_PREFERENCES.voiceEnabled).toBe(false);

    const saved = savePreferences(
      {
        accessibleMode: true,
        highContrast: true,
        largeText: true,
        voiceEnabled: true,
        voiceLang: 'id',
        voiceRate: 2.5, // clamped to 1.4
        voiceVolume: -1, // clamped to 0.1
      },
      mem,
    );
    expect(saved.voiceRate).toBe(1.4);
    expect(saved.voiceVolume).toBe(0.1);
    expect(loadPreferences(mem)).toEqual(saved);

    expect(normalizePreferences({ voiceLang: 'invalid' }).voiceLang).toBe('auto');
  });

  it('resolves English and Bahasa Indonesia speech locales and never speaks PIN mask digits', () => {
    expect(resolveSpeechLocale('en', 'auto')).toBe('en-US');
    expect(resolveSpeechLocale('id', 'auto')).toBe('id-ID');
    expect(resolveSpeechLocale('en', 'id')).toBe('id-ID');
    expect(resolveSpeechLocale('id', 'en')).toBe('en-US');

    // PIN screen announcement skips line 0 (PIN dots)
    const pinPrompt = buildScreenAnnouncement({
      title: 'Masukkan PIN Anda',
      lines: ['•  •  _  _', '', 'Tekan ENTER setelah selesai'],
      entry: 'pin',
    });
    expect(pinPrompt).toBe('Masukkan PIN Anda. Tekan ENTER setelah selesai');
    expect(pinPrompt).not.toContain('•');

    // Regular screen reads title and lines
    const balPrompt = buildScreenAnnouncement({
      title: 'Account balance (USD)',
      lines: ['Available: $5,240.50'],
      entry: null,
    });
    expect(balPrompt).toContain('$5,240.50');
  });

  it('does not speak when disabled and invokes speechSynthesis when enabled', () => {
    const speak = vi.fn();
    const cancel = vi.fn();
    const fakeSynth = { speak, cancel, getVoices: () => [{ lang: 'id-ID', name: 'ID Voice' }] };
    class FakeUtterance {
      constructor(text) {
        this.text = text;
      }
    }

    // Disabled -> no-op
    expect(speakText('Hello', { enabled: false }, { synth: fakeSynth, UtteranceCtor: FakeUtterance })).toBe(false);
    expect(speak).not.toHaveBeenCalled();

    // Enabled -> speaks with Indonesian voice & configured rate/volume
    expect(
      speakText(
        'Selamat datang',
        { enabled: true, appLang: 'id', voiceLang: 'id', rate: 1.1, volume: 0.8 },
        { synth: fakeSynth, UtteranceCtor: FakeUtterance },
      ),
    ).toBe(true);
    expect(cancel).toHaveBeenCalledTimes(1);
    expect(speak).toHaveBeenCalledTimes(1);
    const spoken = speak.mock.calls[0][0];
    expect(spoken.lang).toBe('id-ID');
    expect(spoken.rate).toBe(1.1);
    expect(spoken.volume).toBe(0.8);
    expect(spoken.voice?.lang).toBe('id-ID');
  });
});
