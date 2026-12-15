// Cash dispenser planning: pick notes from the cassettes so the customer gets the fewest notes
// the inventory allows. Bounded knapsack scaled by the GCD of cassette denominations so any
// currency (USD $10, JPY ¥1,000, IDR Rp 50.000, etc.) solves exactly and quickly.

import { DEFAULT_CURRENCY } from './currencies.js';
import { formatDenomination } from './money.js';

export const DEFAULT_CASSETTES = { 100: 20, 50: 40, 20: 80, 10: 60 };

function gcd(a, b) {
  let x = Math.abs(a);
  let y = Math.abs(b);
  while (y) {
    [x, y] = [y, x % y];
  }
  return x || 1;
}

export function planDispense(amountMajor, cassettes = DEFAULT_CASSETTES) {
  if (!Number.isInteger(amountMajor) || amountMajor <= 0) return null;
  const denoms = Object.keys(cassettes)
    .map(Number)
    .filter((d) => Number.isInteger(d) && d > 0)
    .sort((a, b) => b - a);
  if (!denoms.length) return null;

  const baseUnit = denoms.reduce((acc, d) => gcd(acc, d));
  if (amountMajor % baseUnit !== 0) return null;

  const target = amountMajor / baseUnit;

  // best[u] = { count, notes } for the fewest notes found to make u * baseUnit
  let best = new Array(target + 1).fill(null);
  best[0] = { count: 0, notes: {} };
  for (const d of denoms) {
    const unit = d / baseUnit;
    const available = cassettes[d] || 0;
    const next = best.slice();
    for (let u = 0; u <= target; u++) {
      if (!best[u]) continue;
      for (let k = 1; k <= available && u + k * unit <= target; k++) {
        const v = u + k * unit;
        const count = best[u].count + k;
        if (!next[v] || count < next[v].count) {
          next[v] = { count, notes: { ...best[u].notes, [d]: k } };
        }
      }
    }
    best = next;
  }
  return best[target];
}

export function takeNotes(cassettes, notes) {
  const out = { ...cassettes };
  for (const [d, n] of Object.entries(notes)) out[d] -= n;
  return out;
}

export function describeNotes(notes, currency = DEFAULT_CURRENCY) {
  return Object.entries(notes)
    .sort((a, b) => Number(b[0]) - Number(a[0]))
    .map(([d, n]) => `${n} × ${formatDenomination(Number(d), currency)}`)
    .join(' + ');
}
