// Simulated host-side QR Cardless Withdrawal Authorization Manager.
//
// Security model:
// - The QR payload contains ONLY an opaque, time-limited public challenge token
//   (e.g. "SATM1:QW-4K8P-9M2X"), NEVER the underlying authorization secret.
// - A 256-bit cryptographically random secret stays exclusively inside the host
//   closure and signs the mobile approval proof with HMAC-SHA256.
// - Each challenge is strictly time-limited, single-use, and protected against
//   replay and duplicate transaction execution.

import { DEFAULT_CURRENCY } from './currencies.js';
import { constantTimeEqual, randomHex, toHex } from './security.js';

export const QR_PREFIX = 'SATM1:';
export const DEFAULT_CARDLESS_TTL_MS = 90_000;

const TOKEN_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

function randomTokenCode() {
  const bytes = globalThis.crypto.getRandomValues(new Uint8Array(8));
  let raw = '';
  for (let i = 0; i < 8; i++) {
    raw += TOKEN_ALPHABET[bytes[i] % TOKEN_ALPHABET.length];
  }
  return `QW-${raw.slice(0, 4)}-${raw.slice(4, 8)}`;
}

async function computeApprovalMac(secretHex, { tokenId, account, amountCents, currency, expiresAt }) {
  const subtle = globalThis.crypto.subtle;
  const enc = new TextEncoder();
  const key = await subtle.importKey('raw', enc.encode(secretHex), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const msg = `${tokenId}|${account}|${amountCents}|${currency}|${expiresAt}`;
  const sig = await subtle.sign('HMAC', key, enc.encode(msg));
  return toHex(new Uint8Array(sig).slice(0, 12));
}

export function normalizeCardlessInput(raw) {
  if (!raw || typeof raw !== 'string') return '';
  const trimmed = raw.trim().toUpperCase();
  return trimmed.startsWith(QR_PREFIX) ? trimmed.slice(QR_PREFIX.length).trim() : trimmed;
}

export function createCardlessManager({ ttlMs = DEFAULT_CARDLESS_TTL_MS, now = () => Date.now() } = {}) {
  // Challenges live only in this host closure; authSecret is never returned to callers.
  const challenges = new Map();
  const consumedIds = new Set();
  const activeApprovals = new Map(); // tokenId -> proof

  function checkExpiry(record) {
    if (record.status === 'PENDING' || record.status === 'APPROVED') {
      if (now() > record.expiresAt) {
        record.status = 'EXPIRED';
      }
    }
    return record;
  }

  function publicView(record) {
    return {
      tokenId: record.tokenId,
      qrPayload: `${QR_PREFIX}${record.tokenId}`,
      account: record.account,
      amountCents: record.amountCents,
      currency: record.currency,
      status: record.status,
      createdAt: record.createdAt,
      expiresAt: record.expiresAt,
      receipt: record.receipt,
      // Explicitly omit authSecret from every external view!
    };
  }

  return {
    createChallenge({ account = 'CHECKING', amountCents, currency = DEFAULT_CURRENCY, cardId = 'emv-chip' }) {
      if (!Number.isInteger(amountCents) || amountCents <= 0) {
        throw new Error('Invalid cardless amount');
      }
      let tokenId = randomTokenCode();
      while (challenges.has(tokenId) || consumedIds.has(tokenId)) {
        tokenId = randomTokenCode();
      }
      const createdAt = now();
      const record = {
        tokenId,
        authSecret: randomHex(32), // Server-side only; NEVER placed in QR payload.
        account,
        amountCents,
        currency,
        cardId,
        status: 'PENDING',
        createdAt,
        expiresAt: createdAt + ttlMs,
        receipt: false,
      };
      challenges.set(tokenId, record);
      return publicView(record);
    },

    inspect(rawInput) {
      const tokenId = normalizeCardlessInput(rawInput);
      const record = challenges.get(tokenId);
      if (!record) return { ok: false, reason: 'TOKEN_NOT_FOUND' };
      checkExpiry(record);
      if (record.status === 'EXPIRED') return { ok: false, reason: 'TOKEN_EXPIRED', challenge: publicView(record) };
      if (record.status === 'CONSUMED' || consumedIds.has(tokenId)) {
        return { ok: false, reason: 'TOKEN_USED', challenge: publicView(record) };
      }
      if (record.status === 'CANCELLED') return { ok: false, reason: 'TOKEN_CANCELLED', challenge: publicView(record) };
      return { ok: true, challenge: publicView(record) };
    },

    async approve(rawInput, { receipt = false } = {}) {
      const tokenId = normalizeCardlessInput(rawInput);
      const record = challenges.get(tokenId);
      if (!record) return { ok: false, reason: 'TOKEN_NOT_FOUND' };
      checkExpiry(record);
      if (record.status === 'EXPIRED') return { ok: false, reason: 'TOKEN_EXPIRED' };
      if (record.status === 'CONSUMED' || consumedIds.has(tokenId)) return { ok: false, reason: 'TOKEN_USED' };
      if (record.status === 'CANCELLED') return { ok: false, reason: 'TOKEN_CANCELLED' };
      if (record.status === 'APPROVED') return { ok: false, reason: 'ALREADY_APPROVED' };

      const proof = await computeApprovalMac(record.authSecret, record);
      record.status = 'APPROVED';
      record.receipt = Boolean(receipt);
      activeApprovals.set(tokenId, proof);
      return { ok: true, challenge: publicView(record), proofPreview: proof.slice(0, 12) };
    },

    async consume(rawInput) {
      const tokenId = normalizeCardlessInput(rawInput);
      const record = challenges.get(tokenId);
      if (!record) return { ok: false, reason: 'TOKEN_NOT_FOUND' };
      checkExpiry(record);
      if (consumedIds.has(tokenId) || record.status === 'CONSUMED') {
        return { ok: false, reason: 'TOKEN_USED' };
      }
      if (record.status === 'EXPIRED') return { ok: false, reason: 'TOKEN_EXPIRED' };
      if (record.status === 'CANCELLED') return { ok: false, reason: 'TOKEN_CANCELLED' };
      if (record.status !== 'APPROVED') return { ok: false, reason: 'NOT_APPROVED' };

      const storedProof = activeApprovals.get(tokenId) || '';
      const expectedProof = await computeApprovalMac(record.authSecret, record);
      if (!constantTimeEqual(storedProof, expectedProof)) {
        return { ok: false, reason: 'INVALID_PROOF' };
      }

      // Atomically mark consumed BEFORE dispensing so duplicate requests can never succeed.
      record.status = 'CONSUMED';
      consumedIds.add(tokenId);
      activeApprovals.delete(tokenId);
      return { ok: true, challenge: publicView(record), proofPreview: expectedProof.slice(0, 12) };
    },

    cancel(rawInput) {
      const tokenId = normalizeCardlessInput(rawInput);
      const record = challenges.get(tokenId);
      if (!record) return false;
      if (record.status === 'PENDING' || record.status === 'APPROVED') {
        record.status = 'CANCELLED';
        activeApprovals.delete(tokenId);
        return true;
      }
      return false;
    },
  };
}
