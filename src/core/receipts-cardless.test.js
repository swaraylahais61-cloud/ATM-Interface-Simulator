import { describe, expect, it } from 'vitest';
import { createHost } from './bank.js';
import { createCardlessManager, normalizeCardlessInput, QR_PREFIX } from './cardless.js';
import { initialState, S, step } from './machine.js';
import { encodeQrMatrix, qrSvgPaths } from './qr.js';
import { createReceipt, formatReceiptView, sanitizeReceipt } from './receipts.js';
import { describe as describeScreen } from './screens.js';
import { generateCardKey, generateZoneKey } from './security.js';

describe('transaction receipt generation, privacy & localization', () => {
  it('generates formatted receipts for withdrawals, deposits and cardless withdrawals', () => {
    const dep = createReceipt({
      txType: 'DEPOSIT',
      amountMinor: 500_000,
      currency: 'IDR',
      account: 'CHECKING',
      pan: '4000 1234 5678 4321',
      method: 'chip',
      balanceAfterMinor: 16_250_000,
      paperRequested: true,
    });
    expect(dep.ref).toMatch(/^TXN-\d{8}-[0-9A-F]{6}$/);
    expect(dep.maskedRef).toBe('4000 •••• •••• 4321');

    const enView = formatReceiptView(dep, 'en');
    expect(enView.txTypeLabel).toBe('Cash Deposit');
    expect(enView.signedAmount).toBe('+Rp 500.000');
    expect(enView.balanceFormatted).toBe('Rp 16.250.000');
    expect(enView.statusLabel).toBe('Approved & Completed');

    const idView = formatReceiptView(dep, 'id');
    expect(idView.bankName).toBe('ATM SECURE BANK');
    expect(idView.txTypeLabel).toBe('Setor Tunai');
    expect(idView.accountLabel).toBe('Giro');
    expect(idView.statusLabel).toBe('Berhasil');
    expect(idView.signedAmount).toBe('+Rp 500.000');

    const frView = formatReceiptView(dep, 'fr');
    expect(frView.txTypeLabel).toBe('Dépôt espèces');

    const esView = formatReceiptView(dep, 'es');
    expect(esView.txTypeLabel).toBe('Ingreso en efectivo');
  });

  it('never exposes full PANs, PINs, ARQC cryptograms or auth secrets in receipts', () => {
    const receipt = createReceipt({
      txType: 'WITHDRAWAL',
      amountMinor: 10_000,
      currency: 'USD',
      account: 'SAVINGS',
      pan: '4000 1234 5678 4321',
      method: 'nfc',
      balanceAfterMinor: 1_820_000,
      paperRequested: false,
    });
    const raw = JSON.stringify(receipt);
    expect(raw).not.toContain('1234 5678');
    expect(raw).not.toContain('4826');
    expect(receipt.paperRequested).toBe(false);

    const sanitized = sanitizeReceipt({
      ...receipt,
      pin: '4826',
      fullPan: '4000123456784321',
      arqc: 'DEADBEEF',
      authSecret: 'TOPSECRET',
    });
    expect(sanitized).not.toHaveProperty('pin');
    expect(sanitized).not.toHaveProperty('fullPan');
    expect(sanitized).not.toHaveProperty('arqc');
    expect(sanitized).not.toHaveProperty('authSecret');
  });

  it('uses a privacy-safe cardless reference for QR withdrawals', () => {
    const qrRec = createReceipt({
      txType: 'CARDLESS_WITHDRAWAL',
      amountMinor: 20_000,
      currency: 'USD',
      account: 'CHECKING',
      method: 'qr',
    });
    expect(qrRec.maskedRef).toBe('CARDLESS •••• QR');
    expect(formatReceiptView(qrRec, 'id').txTypeLabel).toBe('Tarik Tanpa Kartu (QR)');
  });
});

describe('QR code encoder & cardless authorization security', () => {
  it('encodes valid ISO QR matrices and SVG paths for opaque challenge payloads', () => {
    const matrix = encodeQrMatrix(`${QR_PREFIX}QW-4K8P-9M2X`);
    expect(matrix.size).toBeGreaterThanOrEqual(21);
    expect(matrix.modules).toHaveLength(matrix.size);
    const path = qrSvgPaths(matrix);
    expect(path.startsWith('M')).toBe(true);
  });

  it('never exposes authSecret in challenge objects or QR payloads', () => {
    const mgr = createCardlessManager();
    const challenge = mgr.createChallenge({ amountCents: 10_000, currency: 'USD' });
    expect(challenge).not.toHaveProperty('authSecret');
    expect(challenge.qrPayload).toBe(`${QR_PREFIX}${challenge.tokenId}`);
    expect(normalizeCardlessInput(challenge.qrPayload)).toBe(challenge.tokenId);
  });

  it('enforces token expiration before approval and before consumption', async () => {
    let clock = 1_000_000;
    const mgr = createCardlessManager({ ttlMs: 30_000, now: () => clock });
    const c1 = mgr.createChallenge({ amountCents: 10_000, currency: 'USD' });

    clock += 31_000; // Expired before approval
    expect(mgr.inspect(c1.tokenId)).toMatchObject({ ok: false, reason: 'TOKEN_EXPIRED' });
    expect(await mgr.approve(c1.tokenId)).toMatchObject({ ok: false, reason: 'TOKEN_EXPIRED' });

    // Approved before expiry, then expires before ATM redemption
    const c2 = mgr.createChallenge({ amountCents: 10_000, currency: 'USD' });
    expect((await mgr.approve(c2.tokenId)).ok).toBe(true);
    clock += 31_000;
    expect(await mgr.consume(c2.tokenId)).toMatchObject({ ok: false, reason: 'TOKEN_EXPIRED' });
  });

  it('enforces strict single-use consumption and prevents duplicate withdrawals', async () => {
    const mgr = createCardlessManager();
    const c = mgr.createChallenge({ amountCents: 500_000, currency: 'IDR' });

    // Cannot consume prior to mobile approval
    expect(await mgr.consume(c.tokenId)).toMatchObject({ ok: false, reason: 'NOT_APPROVED' });

    // Approve once
    const approved = await mgr.approve(c.tokenId, { receipt: true });
    expect(approved.ok).toBe(true);
    // Duplicate approval rejected
    expect(await mgr.approve(c.tokenId)).toMatchObject({ ok: false, reason: 'ALREADY_APPROVED' });

    // First consumption succeeds
    const first = await mgr.consume(c.tokenId);
    expect(first.ok).toBe(true);
    expect(first.challenge.status).toBe('CONSUMED');

    // Replay / duplicate consumption rejected
    expect(await mgr.consume(c.tokenId)).toMatchObject({ ok: false, reason: 'TOKEN_USED' });
    expect(mgr.inspect(c.tokenId)).toMatchObject({ ok: false, reason: 'TOKEN_USED' });
  });

  it('completes a cardless withdrawal end-to-end across state machine and bank host', async () => {
    const zoneKey = await generateZoneKey();
    const cardKey = await generateCardKey();
    const host = await createHost({ zoneKey, cardKey });
    const mgr = createCardlessManager();

    let state = initialState({ lang: 'id', currency: 'IDR' });
    ({ state } = step(state, { type: 'START_CARDLESS' }));
    expect(state.screen).toBe(S.CARDLESS_AMOUNT);

    let effects;
    ({ state, effects } = step(state, { type: 'OPTION', id: 'a100' })); // Rp 500.000
    expect(state.screen).toBe(S.CARDLESS_QR);
    expect(effects).toContainEqual({ type: 'createCardless' });

    const challenge = mgr.createChallenge({ amountCents: state.amountCents, currency: 'IDR' });
    ({ state } = step(state, { type: 'CARDLESS_READY', challenge }));
    expect(describeScreen(state).lines[1]).toBe(challenge.tokenId);

    const app = await mgr.approve(challenge.tokenId, { receipt: true });
    expect(app.ok).toBe(true);
    ({ state, effects } = step(state, { type: 'CARDLESS_APPROVED', tokenId: challenge.tokenId, receipt: true }));
    expect(state.screen).toBe(S.AUTHORIZING);
    expect(effects).toContainEqual({ type: 'authorizeCardless', tokenId: challenge.tokenId });

    const consumed = await mgr.consume(challenge.tokenId);
    expect(consumed.ok).toBe(true);
    const before = host.balance('CHECKING', 'IDR').ledger;
    const auth = host.authorizeCardless({
      account: 'CHECKING',
      amountCents: state.amountCents,
      currency: 'IDR',
      tokenId: challenge.tokenId,
    });
    expect(auth.approved).toBe(true);

    ({ state } = step(state, { type: 'AUTH_RESULT', approved: true }));
    expect(state.screen).toBe(S.DISPENSING);
    ({ state } = step(state, { type: 'TIMER', seq: state.seq }));
    expect(state.screen).toBe(S.TAKE_CASH);
    ({ state, effects } = step(state, { type: 'CASH_TAKEN' }));
    expect(effects).toContainEqual({ type: 'complete' });
    expect(state.screen).toBe(S.PRINTING);
    expect(host.complete(auth.holdId)).toBe(true);
    expect(host.balance('CHECKING', 'IDR').ledger).toBe(before - 500_000);
    expect(host.statement('CHECKING', 'IDR')[0]).toMatchObject({
      desc: 'CARDLESS WITHDRAWAL',
      amount: -500_000,
      currency: 'IDR',
    });
  });

  it('handles failed/expired cardless withdrawals cleanly without debiting', () => {
    let state = initialState({ lang: 'en', currency: 'USD' });
    ({ state } = step(state, { type: 'START_CARDLESS' }));
    ({ state } = step(state, { type: 'OPTION', id: 'a100' }));
    ({ state } = step(state, { type: 'CARDLESS_EXPIRED' }));
    expect(state.screen).toBe(S.DECLINED);
    expect(state.reason).toBe('TOKEN_EXPIRED');
    ({ state } = step(state, { type: 'TIMER', seq: state.seq }));
    expect(state.screen).toBe(S.IDLE);
  });
});
