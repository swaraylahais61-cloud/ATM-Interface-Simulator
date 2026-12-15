import { DEFAULT_CURRENCY, getCurrency } from './currencies.js';

const formatterCache = new Map();

function getFormatter(code, decimals) {
  const key = `${code}:${decimals}`;
  if (!formatterCache.has(key)) {
    const cur = getCurrency(code);
    formatterCache.set(
      key,
      new Intl.NumberFormat(cur.locale, {
        style: 'currency',
        currency: cur.code,
        minimumFractionDigits: decimals,
        maximumFractionDigits: decimals,
      }),
    );
  }
  return formatterCache.get(key);
}

function renderWithSymbol(formatter, amount, symbol) {
  return formatter
    .formatToParts(amount)
    .map((part) => (part.type === 'currency' ? symbol : part.value))
    .join('')
    .replace(/[\u00A0\u202F]/g, ' ');
}

/**
 * Formats an integer minor-unit amount (e.g. cents for USD, rupiah for IDR, yen for JPY)
 * according to the target currency's locale, decimal precision, separators and symbol.
 */
export function formatMoney(minorAmount, code = DEFAULT_CURRENCY) {
  const cur = getCurrency(code);
  const major = minorAmount / cur.minorUnit;
  const formatter = getFormatter(cur.code, cur.decimals);
  return renderWithSymbol(formatter, major, cur.symbol);
}

/**
 * Formats a whole major-unit value without fractional digits — used for banknote
 * denominations, preset ATM buttons, and withdrawal/deposit rules.
 */
export function formatWhole(majorAmount, code = DEFAULT_CURRENCY) {
  const cur = getCurrency(code);
  const formatter = getFormatter(cur.code, 0);
  return renderWithSymbol(formatter, majorAmount, cur.symbol);
}

/**
 * Formats a typed major-unit entry string (e.g. "250" -> "$250", "500000" -> "Rp 500.000").
 */
export function formatEntry(entry, code = DEFAULT_CURRENCY) {
  const n = Number(entry || 0);
  return formatWhole(Number.isFinite(n) ? n : 0, code);
}

/**
 * Formats a compact banknote label for cassette inventory displays (e.g. "$100×20", "Rp 100.000×60").
 */
export function formatDenomination(denomMajor, code = DEFAULT_CURRENCY) {
  return formatWhole(denomMajor, code);
}
