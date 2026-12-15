// Realistic physical ATM Cash Dispenser Outlet with animated multi-currency banknotes.
// Renders stacked SVG banknotes matching the exact dispensed denominations from the
// bounded-knapsack planner, animates emergence on CASH_PRESENTED and retraction on
// CASH_RETRACTED, and synchronizes collection with the state machine & bank host holds.

import { useMemo } from 'react';
import { getCurrency } from '../core/currencies.js';
import { uiStrings } from '../core/i18n-ui.js';
import { S, TIMING } from '../core/machine.js';
import { formatDenomination, formatMoney } from '../core/money.js';
import { IconCash, IconClock } from './Icons.jsx';

// Authentic banknote visual palettes per currency for realistic visual recognition.
const NOTE_PALETTES = {
  USD: { base: '#2c5545', accent: '#6fa88d', ink: '#e8f5ee', seal: '#a7d7be' },
  IDR: { base: '#7c2d3a', accent: '#d97787', ink: '#fdf2f4', seal: '#f3b4bf' },
  EUR: { base: '#264473', accent: '#6b9be0', ink: '#eef5ff', seal: '#b5d0f8' },
  GBP: { base: '#4a3267', accent: '#9d7ec4', ink: '#f5f0fc', seal: '#cbb8e6' },
  ZAR: { base: '#345848', accent: '#83b89e', ink: '#eef7f2', seal: '#bfe0cf' },
  LRD: { base: '#5f4326', accent: '#c49660', ink: '#fbf5ee', seal: '#e3c39d' },
  JPY: { base: '#3d4c63', accent: '#8da4c4', ink: '#f1f5fa', seal: '#c2d2e8' },
  AUD: { base: '#2d5c66', accent: '#71b7c4', ink: '#edf9fb', seal: '#b2dfe8' },
  CAD: { base: '#6e3737', accent: '#c97b7b', ink: '#fcf1f1', seal: '#eababa' },
  SGD: { base: '#2b4f6e', accent: '#6ea4d4', ink: '#eef6fc', seal: '#b3d4f0' },
};

function expandNotes(notesMap, currency) {
  if (!notesMap || typeof notesMap !== 'object') return [];
  const list = [];
  const sorted = Object.entries(notesMap)
    .map(([d, count]) => [Number(d), Number(count)])
    .filter(([, count]) => count > 0)
    .sort((a, b) => b[0] - a[0]);

  for (const [denom, count] of sorted) {
    // Show up to 5 individual stacked notes visually, with a "+N" badge if more.
    for (let i = 0; i < count && list.length < 5; i++) {
      list.push({ denom, label: formatDenomination(denom, currency) });
    }
  }
  const totalNotes = sorted.reduce((s, [, c]) => s + c, 0);
  return { notes: list, totalNotes };
}

function BanknoteSvg({ label, currencyCode, palette, index }) {
  return (
    <svg
      className="banknote-svg"
      style={{ '--note-idx': index }}
      viewBox="0 0 210 96"
      role="img"
      aria-label={`${label} ${currencyCode}`}
    >
      {/* Outer paper border */}
      <rect x="2" y="2" width="206" height="92" rx="5" fill={palette.base} stroke={palette.accent} strokeWidth="2.5" />
      {/* Inner guilloche frame */}
      <rect
        x="9"
        y="9"
        width="192"
        height="78"
        rx="3"
        fill="none"
        stroke={palette.seal}
        strokeWidth="1"
        strokeDasharray="4 2"
        opacity="0.7"
      />
      {/* Security thread */}
      <line x1="154" y1="8" x2="154" y2="88" stroke={palette.seal} strokeWidth="2.2" opacity="0.45" />
      {/* Central medallion */}
      <ellipse cx="105" cy="48" rx="46" ry="26" fill="rgba(0,0,0,0.22)" stroke={palette.accent} strokeWidth="1.2" />
      {/* Corner denomination stamps */}
      <text x="16" y="26" fill={palette.ink} fontSize="11" fontWeight="700" fontFamily="monospace">
        {label}
      </text>
      <text x="194" y="80" fill={palette.ink} fontSize="11" fontWeight="700" fontFamily="monospace" textAnchor="end">
        {label}
      </text>
      {/* Bank issuer stamp */}
      <text x="194" y="24" fill={palette.seal} fontSize="8" fontWeight="700" fontFamily="sans-serif" textAnchor="end" letterSpacing="1">
        SECURE BANK · {currencyCode}
      </text>
      {/* Prominent center denomination */}
      <text x="105" y="53" fill={palette.ink} fontSize="18" fontWeight="700" fontFamily="monospace" textAnchor="middle">
        {label}
      </text>
      <text x="16" y="80" fill={palette.seal} fontSize="7.5" fontFamily="monospace" opacity="0.85">
        SIMULATED NOTE
      </text>
    </svg>
  );
}

export default function CashDispenser({
  screen,
  amountCents,
  currency,
  dispensedNotes,
  cashDeadline,
  nowMs,
  retractionRef,
  lang,
  timeExtended = false,
  onCollectCash,
  onRetractNow,
  onExtendTime,
}) {
  const allUi = uiStrings(lang);
  const hw = allUi.terminal.hardware;
  const dispUi = allUi.dispenser;
  const p6 = allUi.phase6;
  const cur = getCurrency(currency);
  const palette = NOTE_PALETTES[cur.code] || NOTE_PALETTES.USD;

  const isDispensing = screen === S.DISPENSING;
  const isPresented = screen === S.TAKE_CASH;
  const isRetracted = screen === S.CASH_RETRACTED;

  const expanded = useMemo(() => {
    const fallbackNotes =
      !dispensedNotes && amountCents > 0 ? { [cur.step]: Math.max(1, Math.round(amountCents / (cur.minorUnit * cur.step))) } : dispensedNotes;
    return expandNotes(fallbackNotes, cur.code);
  }, [dispensedNotes, amountCents, cur.code, cur.minorUnit, cur.step]);

  const cashSec = isPresented && cashDeadline ? Math.max(0, Math.ceil((cashDeadline - nowMs) / 1000)) : 0;
  const cashPct =
    isPresented && cashDeadline ? Math.max(0, Math.min(100, ((cashDeadline - nowMs) / TIMING.takeCash) * 100)) : 0;

  let statusClass = 'idle';
  let statusText = hw.cashIdle;
  let ledClass = 'idle';

  if (isDispensing) {
    statusClass = 'dispensing';
    statusText = dispUi.feedingNotes;
    ledClass = 'ready-blink';
  } else if (isPresented) {
    statusClass = 'presented';
    statusText = dispUi.collectPrompt;
    ledClass = cashSec <= 8 ? 'warn-blink' : 'active';
  } else if (isRetracted) {
    statusClass = 'retracted';
    statusText = retractionRef ? `${hw.cashRetracted} · ${retractionRef}` : hw.cashRetracted;
    ledClass = 'danger';
  }

  return (
    <div className={`dispenser-bay state-${statusClass}`} role="region" aria-label={hw.cashTitle}>
      <div className="dispenser-head">
        <span className="hw-slot-title">
          <IconCash size={14} />
          <span>{hw.cashTitle}</span>
        </span>
        <div className="dispenser-head-right">
          {isPresented && (
            <span className={cashSec <= 8 ? 'disp-timer warn' : 'disp-timer'} aria-live="polite">
              <IconClock size={12} />
              <span>{cashSec}s</span>
            </span>
          )}
          <span className={`led led-${ledClass}`} aria-hidden="true" />
        </div>
      </div>

      {/* Physical recessed cash outlet mouth & mechanical shutter */}
      <div className={`dispenser-mouth state-${statusClass}`}>
        <div className="dispenser-shutter-lip" aria-hidden="true" />
        <div className="dispenser-cavity">
          {isDispensing && (
            <div className="dispenser-feeding" role="status" aria-live="polite">
              <span className="feed-pulse" aria-hidden="true" />
              <span>{dispUi.countingStatus(formatMoney(amountCents, cur.code))}</span>
            </div>
          )}

          {(isPresented || isRetracted) && expanded.notes.length > 0 && (
            <button
              type="button"
              className={`cash-stack-trigger ${isRetracted ? 'retracting' : 'emerging'}`}
              disabled={!isPresented}
              onClick={onCollectCash}
              aria-label={isPresented ? dispUi.collectAria(formatMoney(amountCents, cur.code)) : hw.cashRetracted}
            >
              <div className="cash-stack">
                {expanded.notes.map((n, idx) => (
                  <BanknoteSvg
                    key={`${n.denom}-${idx}`}
                    label={n.label}
                    currencyCode={cur.code}
                    palette={palette}
                    index={idx}
                  />
                ))}
              </div>
              {expanded.totalNotes > expanded.notes.length && (
                <span className="cash-extra-badge">
                  +{expanded.totalNotes - expanded.notes.length} {dispUi.moreNotes}
                </span>
              )}
            </button>
          )}

          {!isDispensing && !isPresented && !isRetracted && (
            <div className="dispenser-closed-label">{hw.cashIdle}</div>
          )}
        </div>
      </div>

      {/* Action footer & countdown progress */}
      <div className="dispenser-footer">
        <span className="dispenser-status-text">{statusText}</span>

        {isPresented && (
          <>
            <div className="cash-countdown-bar" aria-hidden="true">
              <span className={cashSec <= 8 ? 'warn' : ''} style={{ width: `${cashPct}%` }} />
            </div>
            <div className="dispenser-actions">
              <button type="button" className="btn primary small" onClick={onCollectCash}>
                <IconCash size={14} />
                <span>{dispUi.collectBtn(formatMoney(amountCents, cur.code))}</span>
              </button>
              {!timeExtended && onExtendTime && (
                <button type="button" className="btn ghost small" onClick={onExtendTime}>
                  <IconClock size={13} />
                  <span>{p6.extendTimeBtn}</span>
                </button>
              )}
              <button type="button" className="hw-micro-link" onClick={onRetractNow}>
                {hw.cashTimeoutNow}
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
