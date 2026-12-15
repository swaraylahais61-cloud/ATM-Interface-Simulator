// Local persistence for simulated ATM balances, currency-tagged history, receipts,
// cassette inventories and the hash-chained electronic journal.
//
// SECURITY INVARIANT:
// This module uses an explicit allowlist and NEVER persists PINs, PBKDF2 hashes,
// salts, encryption keys, card keys, or cardless authorization secrets.

import { CURRENCY_CODES } from './currencies.js';
import { sanitizeReceipt } from './receipts.js';

export const DEMO_STORAGE_KEY = 'secure-atm:demo-state:v1';
export const STORAGE_SCHEMA_VERSION = 1;

function getDefaultStorage() {
  try {
    return globalThis.localStorage || null;
  } catch {
    return null;
  }
}

function sanitizeLedgers(ledgers) {
  if (!ledgers || typeof ledgers !== 'object') return null;
  const clean = {};
  for (const code of CURRENCY_CODES) {
    const entry = ledgers[code];
    if (!entry || !entry.accounts) continue;
    clean[code] = {
      withdrawnToday: Number.isInteger(entry.withdrawnToday) ? entry.withdrawnToday : 0,
      accounts: {
        CHECKING: {
          balance: Number.isInteger(entry.accounts.CHECKING?.balance) ? entry.accounts.CHECKING.balance : 0,
          history: Array.isArray(entry.accounts.CHECKING?.history)
            ? entry.accounts.CHECKING.history.slice(0, 40).map((r) => ({
                date: String(r.date || ''),
                desc: String(r.desc || ''),
                amount: Number(r.amount || 0),
                currency: String(r.currency || code),
              }))
            : [],
        },
        SAVINGS: {
          balance: Number.isInteger(entry.accounts.SAVINGS?.balance) ? entry.accounts.SAVINGS.balance : 0,
          history: Array.isArray(entry.accounts.SAVINGS?.history)
            ? entry.accounts.SAVINGS.history.slice(0, 40).map((r) => ({
                date: String(r.date || ''),
                desc: String(r.desc || ''),
                amount: Number(r.amount || 0),
                currency: String(r.currency || code),
              }))
            : [],
        },
      },
    };
  }
  return clean;
}

function sanitizeCardState(cardState) {
  if (!cardState || typeof cardState !== 'object') return null;
  return {
    lastAtc: Number.isInteger(cardState.lastAtc) ? cardState.lastAtc : 0,
    blocked: Boolean(cardState.blocked),
    failed: Number.isInteger(cardState.failed) ? cardState.failed : 0,
    ledgers: sanitizeLedgers(cardState.ledgers),
    activityLog: {
      CHECKING: Array.isArray(cardState.activityLog?.CHECKING)
        ? cardState.activityLog.CHECKING.slice(0, 30)
        : [],
      SAVINGS: Array.isArray(cardState.activityLog?.SAVINGS)
        ? cardState.activityLog.SAVINGS.slice(0, 30)
        : [],
    },
  };
}

export function serializeDemoState({ cards, cassettesByCurrency, receipts, journalEntries }) {
  const safeCards = {};
  if (cards && typeof cards === 'object') {
    for (const [cardId, data] of Object.entries(cards)) {
      const clean = sanitizeCardState(data);
      if (clean) safeCards[cardId] = clean;
    }
  }
  const safeReceipts = Array.isArray(receipts)
    ? receipts.slice(0, 50).map(sanitizeReceipt).filter(Boolean)
    : [];

  const safeJournal = Array.isArray(journalEntries)
    ? journalEntries.slice(-120).map((e) => ({
        seq: e.seq,
        at: e.at,
        kind: e.kind,
        detail: e.detail || '',
        prev: e.prev,
        hash: e.hash,
        ...(e.receiptRef ? { receiptRef: e.receiptRef } : {}),
      }))
    : [];

  return {
    version: STORAGE_SCHEMA_VERSION,
    savedAt: new Date().toISOString(),
    cards: safeCards,
    cassettesByCurrency: cassettesByCurrency || null,
    receipts: safeReceipts,
    journalEntries: safeJournal,
  };
}

export function saveDemoState(payload, storage = getDefaultStorage()) {
  if (!storage) return false;
  try {
    const serialized = serializeDemoState(payload);
    storage.setItem(DEMO_STORAGE_KEY, JSON.stringify(serialized));
    return true;
  } catch {
    return false;
  }
}

export function loadDemoState(storage = getDefaultStorage()) {
  if (!storage) return null;
  try {
    const raw = storage.getItem(DEMO_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || parsed.version !== STORAGE_SCHEMA_VERSION) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function clearDemoState(storage = getDefaultStorage()) {
  if (!storage) return false;
  try {
    storage.removeItem(DEMO_STORAGE_KEY);
    return true;
  } catch {
    return false;
  }
}
