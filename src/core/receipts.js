// Privacy-safe transaction receipt engine.
// Generates immutable receipt records after successful deposits, withdrawals and cardless
// withdrawals, and formats them in the user's currently selected language.
//
// SECURITY INVARIANT: Receipts never include PINs, full PANs, ARQC cryptograms,
// cardless authorization secrets, or any authentication tokens.

import { maskPan } from './cards.js';
import { DEFAULT_CURRENCY } from './currencies.js';
import { DEFAULT_LANGUAGE, strings } from './i18n.js';
import { uiStrings } from './i18n-ui.js';
import { formatMoney } from './money.js';
import { randomHex } from './security.js';

const SENSITIVE_KEYS = new Set(['pin', 'pan', 'fullPan', 'arqc', 'authSecret', 'secret', 'token', 'pinHash', 'salt', 'privateKey']);

export function generateReceiptRef(now = new Date()) {
  const ymd = now.toISOString().slice(0, 10).replace(/-/g, '');
  return `TXN-${ymd}-${randomHex(3)}`;
}

/**
 * Creates a sanitized, persistence-safe receipt record.
 */
export function createReceipt({
  txType, // 'WITHDRAWAL' | 'DEPOSIT' | 'CARDLESS_WITHDRAWAL'
  status = 'COMPLETED',
  amountMinor,
  currency = DEFAULT_CURRENCY,
  account = 'CHECKING',
  pan = null,
  method = 'chip', // 'chip' | 'nfc' | 'qr'
  balanceAfterMinor = null,
  paperRequested = true,
  ref = null,
  at = null,
}) {
  const timestamp = at || new Date().toISOString();
  const maskedRef = method === 'qr' || !pan ? 'CARDLESS •••• QR' : maskPan(pan);
  return {
    id: ref || generateReceiptRef(new Date(timestamp)),
    ref: ref || generateReceiptRef(new Date(timestamp)),
    at: timestamp,
    txType,
    status,
    amountMinor,
    currency,
    account,
    maskedRef,
    method,
    balanceAfterMinor,
    paperRequested: Boolean(paperRequested),
    terminalId: 'SATM-001',
  };
}

/**
 * Strips any accidentally attached sensitive keys (defense-in-depth for persisted records).
 */
export function sanitizeReceipt(record) {
  if (!record || typeof record !== 'object') return null;
  const clean = {};
  for (const [k, v] of Object.entries(record)) {
    if (!SENSITIVE_KEYS.has(k)) clean[k] = v;
  }
  return clean;
}

/**
 * Produces localized, display-ready receipt fields for the modal and print stylesheet.
 */
export function formatReceiptView(receipt, lang = DEFAULT_LANGUAGE) {
  const t = strings(lang);
  const ui = uiStrings(lang).receipt;
  const localeMap = { en: 'en-US', fr: 'fr-FR', es: 'es-ES', id: 'id-ID' };
  const locale = localeMap[lang] || 'en-US';
  const dateObj = new Date(receipt.at);
  const dateText = Number.isNaN(dateObj.getTime())
    ? receipt.at
    : dateObj.toLocaleString(locale, {
        year: 'numeric',
        month: 'short',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
      });

  const txTypeLabel = ui.types[receipt.txType] || receipt.txType;
  const statusLabel = ui.statuses[receipt.status] || receipt.status;
  const methodLabel = ui.methods[receipt.method] || receipt.method;
  const accountLabel = t[receipt.account] || receipt.account;
  const signedAmount =
    receipt.txType === 'DEPOSIT'
      ? `+${formatMoney(receipt.amountMinor, receipt.currency)}`
      : `-${formatMoney(receipt.amountMinor, receipt.currency)}`;

  return {
    bankName: ui.bankName,
    subtitle: ui.subtitle,
    ref: receipt.ref,
    dateText,
    txTypeLabel,
    statusLabel,
    methodLabel,
    accountLabel,
    maskedRef: receipt.maskedRef,
    currency: receipt.currency,
    amountFormatted: formatMoney(receipt.amountMinor, receipt.currency),
    signedAmount,
    balanceFormatted:
      typeof receipt.balanceAfterMinor === 'number'
        ? formatMoney(receipt.balanceAfterMinor, receipt.currency)
        : null,
    terminalId: receipt.terminalId || 'SATM-001',
    footerNotice: ui.footerNotice,
    privacyNotice: ui.privacyNotice,
    labels: ui.labels,
  };
}
