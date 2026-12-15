import { CURRENCY_LIST, DEFAULT_CURRENCY, getCurrency, toMinorUnits } from './currencies.js';
import {
  constantTimeEqual,
  decryptPinBlock,
  generateArqc,
  hashPin,
  isWeakPin,
  parsePinBlockIso0,
  randomHex,
} from './security.js';

export const TEST_CARD = { pan: '4000 1234 5678 4321', holder: 'JOHN A. DOE', expiry: '09/29', pin: '4826' };
export const DAILY_LIMIT_CENTS = 100_000;
export const MAX_PIN_TRIES = 3;

const daysAgo = (n) => {
  const d = new Date();
  d.setDate(d.getDate() - n);
  return d.toISOString().slice(0, 10);
};

function seedAccountsForCurrency(cur) {
  return {
    CHECKING: {
      balance: cur.seedCheckingMinor,
      history: cur.seedHistory.CHECKING.map((item) => ({
        date: daysAgo(item.daysAgo),
        desc: item.desc,
        amount: item.amount,
        currency: cur.code,
      })),
    },
    SAVINGS: {
      balance: cur.seedSavingsMinor,
      history: cur.seedHistory.SAVINGS.map((item) => ({
        date: daysAgo(item.daysAgo),
        desc: item.desc,
        amount: item.amount,
        currency: cur.code,
      })),
    },
  };
}

function seedMultiCurrencyLedgers() {
  const ledgers = {};
  for (const cur of CURRENCY_LIST) {
    ledgers[cur.code] = {
      withdrawnToday: 0,
      accounts: seedAccountsForCurrency(cur),
    };
  }
  return ledgers;
}

// Simulated card issuer ("host"). It holds the only copy of the PIN hash and the card key,
// keeps the PIN retry counter server-side (pulling the card out doesn't reset it) and refuses
// replayed or forged authorisation requests.
//
// Multi-currency design: each supported currency maintains its own independent sub-ledger
// (Checking & Savings in integer minor units, plus its own daily withdrawal counter).
// Switching currency never silently converts or mutates balances in other currencies,
// and every transaction record retains the exact currency in which it occurred.
export async function createHost({ zoneKey, cardKey, pan = TEST_CARD.pan, pin = TEST_CARD.pin, persisted = null }) {
  const baseLedgers = seedMultiCurrencyLedgers();
  if (persisted?.ledgers) {
    for (const cur of CURRENCY_LIST) {
      const saved = persisted.ledgers[cur.code];
      if (saved?.accounts?.CHECKING && saved?.accounts?.SAVINGS) {
        baseLedgers[cur.code] = {
          withdrawnToday: Number.isInteger(saved.withdrawnToday) ? saved.withdrawnToday : 0,
          accounts: {
            CHECKING: {
              balance: saved.accounts.CHECKING.balance,
              history: [...(saved.accounts.CHECKING.history || [])],
            },
            SAVINGS: {
              balance: saved.accounts.SAVINGS.balance,
              history: [...(saved.accounts.SAVINGS.history || [])],
            },
          },
        };
      }
    }
  }

  const card = {
    pan,
    salt: randomHex(16),
    pinHash: '',
    failed: Number.isInteger(persisted?.failed) ? persisted.failed : 0,
    blocked: Boolean(persisted?.blocked),
    lastAtc: Number.isInteger(persisted?.lastAtc) ? persisted.lastAtc : 0,
    ledgers: baseLedgers,
    activityLog: {
      CHECKING: Array.isArray(persisted?.activityLog?.CHECKING) ? [...persisted.activityLog.CHECKING] : [],
      SAVINGS: Array.isArray(persisted?.activityLog?.SAVINGS) ? [...persisted.activityLog.SAVINGS] : [],
    },
  };
  card.pinHash = await hashPin(pin, card.salt);
  const holds = new Map();

  const getLedger = (currency = DEFAULT_CURRENCY) => {
    const code = getCurrency(currency).code;
    return card.ledgers[code];
  };

  const held = (account, currency = DEFAULT_CURRENCY) => {
    const code = getCurrency(currency).code;
    return [...holds.values()]
      .filter((h) => h.account === account && h.currency === code)
      .reduce((s, h) => s + h.amountCents, 0);
  };

  const heldInCurrency = (currency = DEFAULT_CURRENCY) => {
    const code = getCurrency(currency).code;
    return [...holds.values()]
      .filter((h) => h.currency === code)
      .reduce((s, h) => s + h.amountCents, 0);
  };

  return {
    checkCard() {
      return { status: card.blocked ? 'blocked' : 'active' };
    },

    async verifyPin(encrypted) {
      if (card.blocked) return { ok: false, blocked: true, remaining: 0 };
      const pinFromBlock = parsePinBlockIso0(await decryptPinBlock(zoneKey, encrypted), card.pan);
      const candidate = await hashPin(pinFromBlock, card.salt);
      const ok = constantTimeEqual(candidate, card.pinHash);
      if (ok) card.failed = 0;
      else card.failed += 1;
      if (card.failed >= MAX_PIN_TRIES) card.blocked = true;
      return {
        ok,
        blocked: card.blocked,
        remaining: Math.max(0, MAX_PIN_TRIES - card.failed),
        hashPreview: candidate.slice(0, 16),
      };
    },

    async authorize({ account, amountCents, atc, un, arqc, currency }) {
      if (card.blocked) return { approved: false, reason: 'CARD_BLOCKED' };
      if (atc <= card.lastAtc) return { approved: false, reason: 'REPLAY', lastAtc: card.lastAtc };
      const expected = await generateArqc(cardKey, { pan: card.pan, amountCents, atc, un, currency });
      if (!constantTimeEqual(expected, arqc)) return { approved: false, reason: 'BAD_CRYPTOGRAM' };

      const cur = getCurrency(currency || DEFAULT_CURRENCY);
      const ledger = getLedger(cur.code);
      const previousAtc = card.lastAtc;
      card.lastAtc = atc;
      const acct = ledger.accounts[account];
      if (!acct || amountCents <= 0) return { approved: false, reason: 'INVALID_AMOUNT' };
      if (amountCents > acct.balance - held(account, cur.code)) {
        return { approved: false, reason: 'INSUFFICIENT_FUNDS' };
      }
      const dailyLimitMinor = toMinorUnits(cur.dailyLimitMajor, cur.code);
      if (ledger.withdrawnToday + heldInCurrency(cur.code) + amountCents > dailyLimitMinor) {
        return { approved: false, reason: 'DAILY_LIMIT' };
      }
      const holdId = 'H' + randomHex(4);
      holds.set(holdId, { account, amountCents, currency: cur.code, txDesc: 'ATM WITHDRAWAL' });
      return { approved: true, holdId, previousAtc, currency: cur.code };
    },

    // Cardless QR withdrawal authorization after single-use mobile token verification.
    authorizeCardless({ account = 'CHECKING', amountCents, currency = DEFAULT_CURRENCY, tokenId }) {
      if (card.blocked) return { approved: false, reason: 'CARD_BLOCKED' };
      const cur = getCurrency(currency);
      const ledger = getLedger(cur.code);
      const acct = ledger.accounts[account];
      if (!acct || amountCents <= 0) return { approved: false, reason: 'INVALID_AMOUNT' };
      if (amountCents > acct.balance - held(account, cur.code)) {
        return { approved: false, reason: 'INSUFFICIENT_FUNDS' };
      }
      const dailyLimitMinor = toMinorUnits(cur.dailyLimitMajor, cur.code);
      if (ledger.withdrawnToday + heldInCurrency(cur.code) + amountCents > dailyLimitMinor) {
        return { approved: false, reason: 'DAILY_LIMIT' };
      }
      const holdId = 'H' + randomHex(4);
      holds.set(holdId, { account, amountCents, currency: cur.code, txDesc: 'CARDLESS WITHDRAWAL', tokenId });
      return { approved: true, holdId, currency: cur.code };
    },

    // Funds only leave the account once the customer has actually taken the cash.
    complete(holdId) {
      const hold = holds.get(holdId);
      if (!hold) return false;
      holds.delete(holdId);
      const ledger = getLedger(hold.currency);
      const acct = ledger.accounts[hold.account];
      acct.balance -= hold.amountCents;
      ledger.withdrawnToday += hold.amountCents;
      const record = {
        date: daysAgo(0),
        desc: hold.txDesc || 'ATM WITHDRAWAL',
        amount: -hold.amountCents,
        currency: hold.currency,
      };
      acct.history = [record, ...acct.history];
      card.activityLog[hold.account] = [record, ...card.activityLog[hold.account]].slice(0, 30);
      return true;
    },

    reverse(holdId) {
      return holds.delete(holdId);
    },

    async deposit({ account, amountCents, atc, un, arqc, currency = DEFAULT_CURRENCY }) {
      if (card.blocked) return { approved: false, reason: 'CARD_BLOCKED' };
      if (atc <= card.lastAtc) return { approved: false, reason: 'REPLAY', lastAtc: card.lastAtc };
      const cur = getCurrency(currency);
      const expected = await generateArqc(cardKey, {
        pan: card.pan,
        amountCents,
        atc,
        un,
        currency: cur.code,
        txType: 'DEPOSIT',
      });
      if (!constantTimeEqual(expected, arqc)) return { approved: false, reason: 'BAD_CRYPTOGRAM' };
      const previousAtc = card.lastAtc;
      card.lastAtc = atc;

      const ledger = getLedger(cur.code);
      const acct = ledger.accounts[account];
      const maxDepositMinor = toMinorUnits(cur.maxDepositMajor, cur.code);
      if (!acct || amountCents <= 0 || amountCents > maxDepositMinor) {
        return { approved: false, reason: 'DEPOSIT_LIMIT' };
      }
      acct.balance += amountCents;
      const record = {
        date: daysAgo(0),
        desc: 'ATM DEPOSIT',
        amount: amountCents,
        currency: cur.code,
      };
      acct.history = [record, ...acct.history];
      card.activityLog[account] = [record, ...card.activityLog[account]].slice(0, 30);
      return { approved: true, previousAtc, currency: cur.code, balance: acct.balance };
    },

    balance(account, currency = DEFAULT_CURRENCY) {
      const cur = getCurrency(currency);
      const acct = getLedger(cur.code).accounts[account];
      return { ledger: acct.balance, available: acct.balance - held(account, cur.code), currency: cur.code };
    },

    statement(account, currency = DEFAULT_CURRENCY) {
      const cur = getCurrency(currency);
      return getLedger(cur.code).accounts[account].history.slice(0, 5);
    },

    recentActivity(account, currency = DEFAULT_CURRENCY) {
      // Combine live session transactions (across all currencies, retaining their original currency)
      // with seeded history for the currently selected currency.
      const cur = getCurrency(currency);
      const live = card.activityLog[account] || [];
      const seeded = getLedger(cur.code).accounts[account].history.filter((r) => !live.includes(r));
      return [...live, ...seeded].slice(0, 8);
    },

    async changePin(encrypted) {
      const pin = parsePinBlockIso0(await decryptPinBlock(zoneKey, encrypted), card.pan);
      if (isWeakPin(pin)) return { ok: false, reason: 'WEAK' };
      card.salt = randomHex(16);
      card.pinHash = await hashPin(pin, card.salt);
      return { ok: true };
    },

    // Demo control: the bank unblocks the card after the customer calls in.
    unblock() {
      card.blocked = false;
      card.failed = 0;
    },

    // Exports non-sensitive ledger state for local persistence (never exports PINs, hashes or keys).
    exportState() {
      return {
        lastAtc: card.lastAtc,
        blocked: card.blocked,
        failed: card.failed,
        ledgers: card.ledgers,
        activityLog: card.activityLog,
      };
    },

    get snapshot() {
      return { blocked: card.blocked, failed: card.failed, lastAtc: card.lastAtc };
    },
  };
}
