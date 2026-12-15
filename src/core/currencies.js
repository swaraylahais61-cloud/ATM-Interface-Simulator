// Multi-currency registry for the ATM simulator.
// Each currency defines its formatting conventions (locale, decimal precision, symbol),
// realistic ATM note cassettes, preset withdrawal/deposit amounts, daily limits,
// and initial simulated ledger balances.
//
// IMPORTANT FINANCIAL DESIGN:
// Switching the active currency selects that currency's independent simulated sub-account
// and note cassettes. It never silently converts or mutates numerical balances held in
// other currencies.

export const DEFAULT_CURRENCY = 'USD';

export const CURRENCIES = Object.freeze({
  USD: {
    code: 'USD',
    name: 'US Dollar',
    symbol: '$',
    locale: 'en-US',
    decimals: 2,
    minorUnit: 100,
    step: 10,
    dailyLimitMajor: 1_000,
    maxDepositMajor: 5_000,
    fastCashMajor: 100,
    presets: [20, 50, 100, 200, 500],
    cassettes: { 100: 20, 50: 40, 20: 80, 10: 60 },
    seedCheckingMinor: 524_050,
    seedSavingsMinor: 1_830_000,
    seedHistory: {
      CHECKING: [
        { daysAgo: 1, desc: 'POS PURCHASE', amount: -4_500 },
        { daysAgo: 2, desc: 'ATM WITHDRAWAL', amount: -20_000 },
        { daysAgo: 3, desc: 'SALARY CREDIT', amount: 320_000 },
        { daysAgo: 5, desc: 'TRANSFER OUT', amount: -15_000 },
        { daysAgo: 6, desc: 'ONLINE PURCHASE', amount: -8_999 },
      ],
      SAVINGS: [
        { daysAgo: 4, desc: 'INTEREST', amount: 1_215 },
        { daysAgo: 30, desc: 'TRANSFER IN', amount: 50_000 },
      ],
    },
  },
  IDR: {
    code: 'IDR',
    name: 'Indonesian Rupiah',
    symbol: 'Rp',
    locale: 'id-ID',
    decimals: 0,
    minorUnit: 1,
    step: 50_000,
    dailyLimitMajor: 10_000_000,
    maxDepositMajor: 50_000_000,
    fastCashMajor: 500_000,
    presets: [100_000, 300_000, 500_000, 1_000_000, 2_000_000],
    cassettes: { 100_000: 60, 50_000: 80 },
    seedCheckingMinor: 15_750_000,
    seedSavingsMinor: 48_500_000,
    seedHistory: {
      CHECKING: [
        { daysAgo: 1, desc: 'POS PURCHASE', amount: -245_000 },
        { daysAgo: 2, desc: 'ATM WITHDRAWAL', amount: -1_000_000 },
        { daysAgo: 3, desc: 'SALARY CREDIT', amount: 18_500_000 },
        { daysAgo: 5, desc: 'TRANSFER OUT', amount: -750_000 },
        { daysAgo: 6, desc: 'ONLINE PURCHASE', amount: -389_000 },
      ],
      SAVINGS: [
        { daysAgo: 4, desc: 'INTEREST', amount: 125_000 },
        { daysAgo: 30, desc: 'TRANSFER IN', amount: 5_000_000 },
      ],
    },
  },
  EUR: {
    code: 'EUR',
    name: 'Euro',
    symbol: '€',
    locale: 'de-DE',
    decimals: 2,
    minorUnit: 100,
    step: 10,
    dailyLimitMajor: 1_000,
    maxDepositMajor: 5_000,
    fastCashMajor: 100,
    presets: [20, 50, 100, 200, 500],
    cassettes: { 100: 20, 50: 40, 20: 80, 10: 60 },
    seedCheckingMinor: 485_000,
    seedSavingsMinor: 1_620_000,
    seedHistory: {
      CHECKING: [
        { daysAgo: 1, desc: 'POS PURCHASE', amount: -3_850 },
        { daysAgo: 2, desc: 'ATM WITHDRAWAL', amount: -15_000 },
        { daysAgo: 3, desc: 'SALARY CREDIT', amount: 295_000 },
      ],
      SAVINGS: [
        { daysAgo: 4, desc: 'INTEREST', amount: 980 },
        { daysAgo: 30, desc: 'TRANSFER IN', amount: 40_000 },
      ],
    },
  },
  GBP: {
    code: 'GBP',
    name: 'British Pound',
    symbol: '£',
    locale: 'en-GB',
    decimals: 2,
    minorUnit: 100,
    step: 10,
    dailyLimitMajor: 1_000,
    maxDepositMajor: 5_000,
    fastCashMajor: 100,
    presets: [20, 50, 100, 200, 500],
    cassettes: { 50: 30, 20: 80, 10: 60 },
    seedCheckingMinor: 412_075,
    seedSavingsMinor: 1_450_000,
    seedHistory: {
      CHECKING: [
        { daysAgo: 1, desc: 'POS PURCHASE', amount: -3_200 },
        { daysAgo: 2, desc: 'ATM WITHDRAWAL', amount: -10_000 },
        { daysAgo: 3, desc: 'SALARY CREDIT', amount: 260_000 },
      ],
      SAVINGS: [
        { daysAgo: 4, desc: 'INTEREST', amount: 1_100 },
        { daysAgo: 30, desc: 'TRANSFER IN', amount: 35_000 },
      ],
    },
  },
  ZAR: {
    code: 'ZAR',
    name: 'South African Rand',
    symbol: 'R',
    locale: 'en-ZA',
    decimals: 2,
    minorUnit: 100,
    step: 10,
    dailyLimitMajor: 10_000,
    maxDepositMajor: 50_000,
    fastCashMajor: 500,
    presets: [100, 200, 500, 1_000, 2_000],
    cassettes: { 200: 30, 100: 50, 50: 60, 20: 60, 10: 50 },
    seedCheckingMinor: 4_250_000,
    seedSavingsMinor: 12_500_000,
    seedHistory: {
      CHECKING: [
        { daysAgo: 1, desc: 'POS PURCHASE', amount: -48_500 },
        { daysAgo: 2, desc: 'ATM WITHDRAWAL', amount: -100_000 },
        { daysAgo: 3, desc: 'SALARY CREDIT', amount: 2_800_000 },
      ],
      SAVINGS: [
        { daysAgo: 4, desc: 'INTEREST', amount: 34_000 },
        { daysAgo: 30, desc: 'TRANSFER IN', amount: 500_000 },
      ],
    },
  },
  LRD: {
    code: 'LRD',
    name: 'Liberian Dollar',
    symbol: 'L$',
    locale: 'en-LR',
    decimals: 2,
    minorUnit: 100,
    step: 50,
    dailyLimitMajor: 50_000,
    maxDepositMajor: 250_000,
    fastCashMajor: 1_000,
    presets: [500, 1_000, 2_000, 5_000, 10_000],
    cassettes: { 1_000: 40, 500: 60, 100: 80, 50: 60 },
    seedCheckingMinor: 8_540_000,
    seedSavingsMinor: 24_000_000,
    seedHistory: {
      CHECKING: [
        { daysAgo: 1, desc: 'POS PURCHASE', amount: -125_000 },
        { daysAgo: 2, desc: 'ATM WITHDRAWAL', amount: -500_000 },
        { daysAgo: 3, desc: 'SALARY CREDIT', amount: 4_500_000 },
      ],
      SAVINGS: [
        { daysAgo: 4, desc: 'INTEREST', amount: 42_000 },
        { daysAgo: 30, desc: 'TRANSFER IN', amount: 1_000_000 },
      ],
    },
  },
  JPY: {
    code: 'JPY',
    name: 'Japanese Yen',
    symbol: '¥',
    locale: 'ja-JP',
    decimals: 0,
    minorUnit: 1,
    step: 1_000,
    dailyLimitMajor: 150_000,
    maxDepositMajor: 500_000,
    fastCashMajor: 10_000,
    presets: [5_000, 10_000, 20_000, 30_000, 50_000],
    cassettes: { 10_000: 30, 5_000: 30, 1_000: 80 },
    seedCheckingMinor: 485_000,
    seedSavingsMinor: 1_650_000,
    seedHistory: {
      CHECKING: [
        { daysAgo: 1, desc: 'POS PURCHASE', amount: -4_200 },
        { daysAgo: 2, desc: 'ATM WITHDRAWAL', amount: -20_000 },
        { daysAgo: 3, desc: 'SALARY CREDIT', amount: 340_000 },
      ],
      SAVINGS: [
        { daysAgo: 4, desc: 'INTEREST', amount: 850 },
        { daysAgo: 30, desc: 'TRANSFER IN', amount: 50_000 },
      ],
    },
  },
  AUD: {
    code: 'AUD',
    name: 'Australian Dollar',
    symbol: 'A$',
    locale: 'en-AU',
    decimals: 2,
    minorUnit: 100,
    step: 10,
    dailyLimitMajor: 1_000,
    maxDepositMajor: 5_000,
    fastCashMajor: 100,
    presets: [20, 50, 100, 200, 500],
    cassettes: { 100: 20, 50: 40, 20: 80, 10: 60 },
    seedCheckingMinor: 642_000,
    seedSavingsMinor: 2_180_000,
    seedHistory: {
      CHECKING: [
        { daysAgo: 1, desc: 'POS PURCHASE', amount: -5_400 },
        { daysAgo: 2, desc: 'ATM WITHDRAWAL', amount: -20_000 },
        { daysAgo: 3, desc: 'SALARY CREDIT', amount: 380_000 },
      ],
      SAVINGS: [
        { daysAgo: 4, desc: 'INTEREST', amount: 1_650 },
        { daysAgo: 30, desc: 'TRANSFER IN', amount: 60_000 },
      ],
    },
  },
  CAD: {
    code: 'CAD',
    name: 'Canadian Dollar',
    symbol: 'CA$',
    locale: 'en-CA',
    decimals: 2,
    minorUnit: 100,
    step: 10,
    dailyLimitMajor: 1_000,
    maxDepositMajor: 5_000,
    fastCashMajor: 100,
    presets: [20, 50, 100, 200, 500],
    cassettes: { 100: 20, 50: 40, 20: 80, 10: 60 },
    seedCheckingMinor: 589_025,
    seedSavingsMinor: 1_940_000,
    seedHistory: {
      CHECKING: [
        { daysAgo: 1, desc: 'POS PURCHASE', amount: -4_950 },
        { daysAgo: 2, desc: 'ATM WITHDRAWAL', amount: -16_000 },
        { daysAgo: 3, desc: 'SALARY CREDIT', amount: 350_000 },
      ],
      SAVINGS: [
        { daysAgo: 4, desc: 'INTEREST', amount: 1_420 },
        { daysAgo: 30, desc: 'TRANSFER IN', amount: 50_000 },
      ],
    },
  },
  SGD: {
    code: 'SGD',
    name: 'Singapore Dollar',
    symbol: 'S$',
    locale: 'en-SG',
    decimals: 2,
    minorUnit: 100,
    step: 10,
    dailyLimitMajor: 1_000,
    maxDepositMajor: 5_000,
    fastCashMajor: 100,
    presets: [20, 50, 100, 200, 500],
    cassettes: { 100: 20, 50: 40, 10: 80 },
    seedCheckingMinor: 715_000,
    seedSavingsMinor: 2_400_000,
    seedHistory: {
      CHECKING: [
        { daysAgo: 1, desc: 'POS PURCHASE', amount: -6_200 },
        { daysAgo: 2, desc: 'ATM WITHDRAWAL', amount: -20_000 },
        { daysAgo: 3, desc: 'SALARY CREDIT', amount: 420_000 },
      ],
      SAVINGS: [
        { daysAgo: 4, desc: 'INTEREST', amount: 1_890 },
        { daysAgo: 30, desc: 'TRANSFER IN', amount: 75_000 },
      ],
    },
  },
});

export const CURRENCY_LIST = Object.values(CURRENCIES);
export const CURRENCY_CODES = Object.keys(CURRENCIES);

export function getCurrency(code) {
  return CURRENCIES[code] || CURRENCIES[DEFAULT_CURRENCY];
}

export function isSupportedCurrency(code) {
  return Object.prototype.hasOwnProperty.call(CURRENCIES, code);
}

export function toMinorUnits(majorAmount, code = DEFAULT_CURRENCY) {
  const cur = getCurrency(code);
  return Math.round(majorAmount * cur.minorUnit);
}

export function toMajorUnits(minorAmount, code = DEFAULT_CURRENCY) {
  const cur = getCurrency(code);
  return minorAmount / cur.minorUnit;
}

export function initialCassettesByCurrency() {
  const out = {};
  for (const cur of CURRENCY_LIST) {
    out[cur.code] = { ...cur.cassettes };
  }
  return out;
}
