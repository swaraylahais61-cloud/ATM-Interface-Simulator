import { beforeEach, describe, expect, it } from 'vitest';
import { createHost, TEST_CARD } from './bank.js';
import { CURRENCIES, CURRENCY_CODES, getCurrency, toMinorUnits } from './currencies.js';
import { describeNotes, planDispense } from './dispenser.js';
import { initialState, S, step } from './machine.js';
import { formatEntry, formatMoney, formatWhole } from './money.js';
import { describe as describeScreen } from './screens.js';
import { generateArqc, generateCardKey, generateZoneKey } from './security.js';

const REQUIRED_CURRENCIES = ['USD', 'IDR', 'EUR', 'GBP', 'ZAR', 'LRD', 'JPY', 'AUD', 'CAD', 'SGD'];

describe('multi-currency definitions & formatting', () => {
  it('supports all 10 required international currencies', () => {
    for (const code of REQUIRED_CURRENCIES) {
      expect(CURRENCY_CODES).toContain(code);
      const cur = getCurrency(code);
      expect(cur.code).toBe(code);
      expect(cur.presets).toHaveLength(5);
    }
  });

  it('adapts decimal precision, separators, and symbols per currency', () => {
    // 2-decimal currencies
    expect(formatMoney(524_050, 'USD')).toBe('$5,240.50');
    expect(formatMoney(412_075, 'GBP')).toBe('£4,120.75');
    expect(formatMoney(485_000, 'EUR')).toContain('4.850,00');
    expect(formatMoney(485_000, 'EUR')).toContain('€');
    expect(formatMoney(642_000, 'AUD')).toBe('A$6,420.00');
    expect(formatMoney(589_025, 'CAD')).toBe('CA$5,890.25');
    expect(formatMoney(715_000, 'SGD')).toBe('S$7,150.00');
    expect(formatMoney(8_540_000, 'LRD')).toContain('L$');
    expect(formatMoney(8_540_000, 'LRD')).toContain('85,400.00');
    expect(formatMoney(4_250_000, 'ZAR')).toContain('R');

    // 0-decimal currencies (IDR and JPY must have no fractional digits)
    const idrFormatted = formatMoney(15_750_000, 'IDR');
    expect(idrFormatted).toContain('Rp');
    expect(idrFormatted).toContain('15.750.000');
    expect(idrFormatted).not.toMatch(/,\d{2}$/);

    const jpyFormatted = formatMoney(485_000, 'JPY');
    expect(jpyFormatted).toBe('¥485,000');
    expect(jpyFormatted).not.toContain('.');
  });

  it('formats whole denominations, entries, and dispenser plans consistently', () => {
    expect(formatWhole(100_000, 'IDR')).toBe('Rp 100.000');
    expect(formatEntry('500000', 'IDR')).toBe('Rp 500.000');
    expect(formatWhole(10_000, 'JPY')).toBe('¥10,000');
    expect(formatWhole(500, 'LRD')).toBe('L$500');
    expect(describeNotes({ 100_000: 2, 50_000: 1 }, 'IDR')).toBe('2 × Rp 100.000 + 1 × Rp 50.000');
  });

  it('plans optimal cash dispense across high-denomination and standard currencies', () => {
    // IDR cassettes: 100,000 and 50,000
    expect(planDispense(350_000, CURRENCIES.IDR.cassettes)).toEqual({
      count: 4,
      notes: { 100000: 3, 50000: 1 },
    });
    expect(planDispense(125_000, CURRENCIES.IDR.cassettes)).toBeNull();

    // JPY cassettes: 10,000, 5,000, 1,000
    expect(planDispense(28_000, CURRENCIES.JPY.cassettes)).toEqual({
      count: 6,
      notes: { 10000: 2, 5000: 1, 1000: 3 },
    });

    // LRD cassettes: 1,000, 500, 100, 50
    expect(planDispense(1_750, CURRENCIES.LRD.cassettes)).toEqual({
      count: 5,
      notes: { 1000: 1, 500: 1, 100: 2, 50: 1 },
    });

    // ZAR cassettes: 200, 100, 50, 20, 10
    expect(planDispense(380, CURRENCIES.ZAR.cassettes)).toEqual({
      count: 5,
      notes: { 200: 1, 100: 1, 50: 1, 20: 1, 10: 1 },
    });
  });
});

describe('multi-currency bank host, deposits & currency isolation', () => {
  let zoneKey, cardKey, host;
  beforeEach(async () => {
    zoneKey = await generateZoneKey();
    cardKey = await generateCardKey();
    host = await createHost({ zoneKey, cardKey });
  });

  it('keeps currency ledgers independent and never silently alters balances when switching currency', async () => {
    const usdBefore = host.balance('CHECKING', 'USD');
    const idrBefore = host.balance('CHECKING', 'IDR');

    // Withdraw Rp 500,000 in IDR
    const amountMinor = toMinorUnits(500_000, 'IDR');
    const un = '11223344';
    const arqc = await generateArqc(cardKey, {
      pan: TEST_CARD.pan,
      amountCents: amountMinor,
      atc: 1,
      un,
      currency: 'IDR',
    });
    const auth = await host.authorize({
      account: 'CHECKING',
      amountCents: amountMinor,
      atc: 1,
      un,
      arqc,
      currency: 'IDR',
    });
    expect(auth.approved).toBe(true);
    expect(host.complete(auth.holdId)).toBe(true);

    // IDR balance decreased by exactly 500,000; USD balance is completely untouched!
    expect(host.balance('CHECKING', 'IDR').ledger).toBe(idrBefore.ledger - 500_000);
    expect(host.balance('CHECKING', 'USD')).toEqual(usdBefore);
  });

  it('rejects currency-substitution tampering via ARQC verification', async () => {
    const amountMinor = 10_000;
    const un = 'DEADBEEF';
    const arqcUsd = await generateArqc(cardKey, {
      pan: TEST_CARD.pan,
      amountCents: amountMinor,
      atc: 1,
      un,
      currency: 'USD',
    });
    const tampered = await host.authorize({
      account: 'CHECKING',
      amountCents: amountMinor,
      atc: 1,
      un,
      arqc: arqcUsd,
      currency: 'GBP',
    });
    expect(tampered).toMatchObject({ approved: false, reason: 'BAD_CRYPTOGRAM' });
  });

  it('supports cash deposits and retains original transaction currencies in history', async () => {
    // Deposit 1,000,000 IDR
    const depIdr = toMinorUnits(1_000_000, 'IDR');
    const idrBefore = host.balance('CHECKING', 'IDR').ledger;
    const un1 = 'CAFE0001';
    const arqc1 = await generateArqc(cardKey, {
      pan: TEST_CARD.pan,
      amountCents: depIdr,
      atc: 1,
      un: un1,
      currency: 'IDR',
      txType: 'DEPOSIT',
    });
    const res1 = await host.deposit({
      account: 'CHECKING',
      amountCents: depIdr,
      atc: 1,
      un: un1,
      arqc: arqc1,
      currency: 'IDR',
    });
    expect(res1.approved).toBe(true);
    expect(host.balance('CHECKING', 'IDR').ledger).toBe(idrBefore + 1_000_000);

    // Deposit €200 in EUR
    const depEur = toMinorUnits(200, 'EUR');
    const eurBefore = host.balance('CHECKING', 'EUR').ledger;
    const un2 = 'CAFE0002';
    const arqc2 = await generateArqc(cardKey, {
      pan: TEST_CARD.pan,
      amountCents: depEur,
      atc: 2,
      un: un2,
      currency: 'EUR',
      txType: 'DEPOSIT',
    });
    const res2 = await host.deposit({
      account: 'CHECKING',
      amountCents: depEur,
      atc: 2,
      un: un2,
      arqc: arqc2,
      currency: 'EUR',
    });
    expect(res2.approved).toBe(true);
    expect(host.balance('CHECKING', 'EUR').ledger).toBe(eurBefore + 20_000);

    // Statement & recentActivity preserve the exact currency of each transaction
    expect(host.statement('CHECKING', 'IDR')[0]).toMatchObject({
      desc: 'ATM DEPOSIT',
      amount: 1_000_000,
      currency: 'IDR',
    });
    expect(host.statement('CHECKING', 'EUR')[0]).toMatchObject({
      desc: 'ATM DEPOSIT',
      amount: 20_000,
      currency: 'EUR',
    });
    const recent = host.recentActivity('CHECKING', 'USD');
    expect(recent[0]).toMatchObject({ desc: 'ATM DEPOSIT', amount: 20_000, currency: 'EUR' });
    expect(recent[1]).toMatchObject({ desc: 'ATM DEPOSIT', amount: 1_000_000, currency: 'IDR' });
  });
});

describe('multi-currency & deposit state machine flows', () => {
  function toMenu({ lang = 'id', currency = 'IDR' } = {}) {
    let state = initialState({ lang, currency });
    ({ state } = step(state, { type: 'CARD_INSERT', method: 'nfc' }));
    ({ state } = step(state, { type: 'TIMER', seq: state.seq }));
    ({ state } = step(state, { type: 'CARD_STATUS', status: 'active' }));
    ({ state } = step(state, { type: 'OPTION', id: lang }));
    for (const d of '4826') ({ state } = step(state, { type: 'KEY', key: d }));
    ({ state } = step(state, { type: 'KEY', key: 'enter' }));
    ({ state } = step(state, { type: 'PIN_RESULT', ok: true, remaining: 3 }));
    ({ state } = step(state, { type: 'OPTION', id: 'CHECKING' }));
    return state;
  }

  it('completes a cash deposit flow in IDR with Bahasa Indonesia screens', () => {
    let state = toMenu({ lang: 'id', currency: 'IDR' });
    ({ state } = step(state, { type: 'OPTION', id: 'deposit' }));
    expect(state.screen).toBe(S.DEPOSIT);
    const depModel = describeScreen(state);
    expect(depModel.title).toContain('IDR');
    expect(depModel.options[0].label).toBe('Rp 100.000');

    ({ state } = step(state, { type: 'OPTION', id: 'a100' })); // 3rd preset = Rp 500.000
    expect(state.screen).toBe(S.DEPOSIT_CONFIRM);
    expect(state.amountCents).toBe(500_000);
    expect(describeScreen(state).lines[0]).toBe('Rp 500.000');

    let effects;
    ({ state, effects } = step(state, { type: 'OPTION', id: 'receipt' }));
    expect(state.screen).toBe(S.DEPOSITING);
    expect(effects).toContainEqual({ type: 'deposit' });

    ({ state, effects } = step(state, { type: 'DEPOSIT_RESULT', approved: true, balance: 16_250_000, currency: 'IDR' }));
    expect(state.screen).toBe(S.DEPOSIT_COMPLETE);
    expect(state.receiptPending).toBe(true);
    expect(effects).toContainEqual({ type: 'hw', cmd: 'printReceipt' });
    expect(describeScreen(state).title).toBe('Setoran berhasil');
    expect(describeScreen(state).lines[0]).toBe('+Rp 500.000');
  });

  it('validates custom IDR withdrawal amounts against IDR step and daily limit', () => {
    let state = toMenu({ lang: 'id', currency: 'IDR' });
    ({ state } = step(state, { type: 'OPTION', id: 'withdraw' }));
    ({ state } = step(state, { type: 'OPTION', id: 'other' }));
    // Enter 75000 (not a multiple of 50,000) -> rejected
    for (const d of '75000') ({ state } = step(state, { type: 'KEY', key: d }));
    ({ state } = step(state, { type: 'KEY', key: 'enter' }));
    expect(state.screen).toBe(S.OTHER);
    expect(state.error).toBe('amountRules');

    // Enter 250000 (valid multiple of 50,000) -> accepted
    for (const d of '250000') ({ state } = step(state, { type: 'KEY', key: d }));
    ({ state } = step(state, { type: 'KEY', key: 'enter' }));
    expect(state.screen).toBe(S.CONFIRM);
    expect(state.amountCents).toBe(250_000);
  });

  it('allows switching currency inside ATM menu and blocks currency change during confirmation', () => {
    let state = toMenu({ lang: 'en', currency: 'USD' });
    ({ state } = step(state, { type: 'OPTION', id: 'more' }));
    expect(state.screen).toBe(S.MORE_MENU);
    ({ state } = step(state, { type: 'OPTION', id: 'currency' }));
    expect(state.screen).toBe(S.CURRENCY);
    ({ state } = step(state, { type: 'OPTION', id: 'IDR' }));
    expect(state.screen).toBe(S.MENU);
    expect(state.currency).toBe('IDR');

    // Entering confirm locks currency changes until back/completed
    ({ state } = step(state, { type: 'OPTION', id: 'fast' }));
    expect(state.screen).toBe(S.CONFIRM);
    const locked = step(state, { type: 'SET_CURRENCY', currency: 'JPY' });
    expect(locked.state.currency).toBe('IDR');
  });
});
