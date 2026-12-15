// Lightweight, zero-dependency ISO/IEC 18004 QR Code encoder (Byte mode, ECC Level M,
// Versions 1-4, supporting up to 62 UTF-8 bytes — ideal for compact opaque ATM challenge tokens).
// Produces a crisp boolean matrix and SVG string scannable by standard phone cameras and
// the browser's BarcodeDetector API.

const EXP = new Uint8Array(512);
const LOG = new Uint8Array(256);
{
  let x = 1;
  for (let i = 0; i < 255; i++) {
    EXP[i] = x;
    LOG[x] = i;
    x <<= 1;
    if (x & 0x100) x ^= 0x11d;
  }
  for (let i = 255; i < 512; i++) EXP[i] = EXP[i - 255];
}

function gfMul(a, b) {
  if (a === 0 || b === 0) return 0;
  return EXP[LOG[a] + LOG[b]];
}

function rsGeneratorPoly(degree) {
  let poly = [1];
  for (let i = 0; i < degree; i++) {
    const next = new Array(poly.length + 1).fill(0);
    for (let j = 0; j < poly.length; j++) {
      next[j] ^= poly[j];
      next[j + 1] ^= gfMul(poly[j], EXP[i]);
    }
    poly = next;
  }
  return poly;
}

function rsRemainder(data, ecCount) {
  const gen = rsGeneratorPoly(ecCount);
  const rem = new Uint8Array(ecCount);
  for (const byte of data) {
    const factor = byte ^ rem[0];
    rem.copyWithin(0, 1);
    rem[ecCount - 1] = 0;
    for (let i = 0; i < ecCount; i++) {
      rem[i] ^= gfMul(gen[i + 1], factor);
    }
  }
  return rem;
}

// Version specs for Error Correction Level M (1-block versions 1..3 and 2-block version 4).
const VERSIONS_M = [
  { version: 1, size: 21, totalData: 16, ecPerBlock: 10, blocks: 1, align: [] },
  { version: 2, size: 25, totalData: 28, ecPerBlock: 16, blocks: 1, align: [6, 18] },
  { version: 3, size: 29, totalData: 44, ecPerBlock: 26, blocks: 1, align: [6, 22] },
  { version: 4, size: 33, totalData: 64, ecPerBlock: 18, blocks: 2, align: [6, 26] },
];

// Precomputed 15-bit format info for ECC level M (00) and mask 0..7, XORed with 0x5412.
const FORMAT_BITS_M = [0x5412, 0x5125, 0x5e7c, 0x5b4b, 0x45f9, 0x40ce, 0x4f97, 0x4aa0];

function chooseSpec(byteLen) {
  for (const spec of VERSIONS_M) {
    // Byte mode header (4 bits mode + 8 bits len) + data + 4-bit terminator
    if (byteLen + 2 <= spec.totalData) return spec;
  }
  throw new Error(`QR payload too long (${byteLen} bytes; max 62 bytes)`);
}

function buildCodewords(bytes, spec) {
  const bits = [];
  const pushBits = (val, len) => {
    for (let i = len - 1; i >= 0; i--) bits.push((val >>> i) & 1);
  };
  pushBits(0b0100, 4); // Byte mode
  pushBits(bytes.length, 8);
  for (const b of bytes) pushBits(b, 8);
  const maxBits = spec.totalData * 8;
  for (let i = 0; i < 4 && bits.length < maxBits; i++) bits.push(0);
  while (bits.length % 8 !== 0) bits.push(0);
  const data = [];
  for (let i = 0; i < bits.length; i += 8) {
    let b = 0;
    for (let j = 0; j < 8; j++) b = (b << 1) | bits[i + j];
    data.push(b);
  }
  const padBytes = [0xec, 0x11];
  for (let i = 0; data.length < spec.totalData; i++) data.push(padBytes[i & 1]);

  const blockSize = spec.totalData / spec.blocks;
  const dataBlocks = [];
  const ecBlocks = [];
  for (let b = 0; b < spec.blocks; b++) {
    const slice = data.slice(b * blockSize, (b + 1) * blockSize);
    dataBlocks.push(slice);
    ecBlocks.push(Array.from(rsRemainder(slice, spec.ecPerBlock)));
  }

  const out = [];
  for (let i = 0; i < blockSize; i++) {
    for (let b = 0; b < spec.blocks; b++) out.push(dataBlocks[b][i]);
  }
  for (let i = 0; i < spec.ecPerBlock; i++) {
    for (let b = 0; b < spec.blocks; b++) out.push(ecBlocks[b][i]);
  }
  return out;
}

export function encodeQrMatrix(text) {
  const bytes = new TextEncoder().encode(String(text));
  const spec = chooseSpec(bytes.length);
  const size = spec.size;
  const grid = Array.from({ length: size }, () => new Int8Array(size).fill(-1));
  const isFunc = Array.from({ length: size }, () => new Uint8Array(size));

  const setFunc = (r, c, val) => {
    if (r >= 0 && r < size && c >= 0 && c < size) {
      grid[r][c] = val ? 1 : 0;
      isFunc[r][c] = 1;
    }
  };

  const drawFinder = (r0, c0) => {
    for (let dr = -1; dr <= 7; dr++) {
      for (let dc = -1; dc <= 7; dc++) {
        const r = r0 + dr;
        const c = c0 + dc;
        if (r < 0 || r >= size || c < 0 || c >= size) continue;
        const on =
          dr >= 0 &&
          dr <= 6 &&
          dc >= 0 &&
          dc <= 6 &&
          (dr === 0 || dr === 6 || dc === 0 || dc === 6 || (dr >= 2 && dr <= 4 && dc >= 2 && dc <= 4));
        setFunc(r, c, on);
      }
    }
  };

  drawFinder(0, 0);
  drawFinder(0, size - 7);
  drawFinder(size - 7, 0);

  // Timing patterns
  for (let i = 8; i < size - 8; i++) {
    setFunc(6, i, i % 2 === 0);
    setFunc(i, 6, i % 2 === 0);
  }

  // Alignment pattern (Versions 2-4 have one center at align[1], align[1])
  if (spec.align.length >= 2) {
    const center = spec.align[1];
    for (let dr = -2; dr <= 2; dr++) {
      for (let dc = -2; dc <= 2; dc++) {
        const dist = Math.max(Math.abs(dr), Math.abs(dc));
        setFunc(center + dr, center + dc, dist !== 1);
      }
    }
  }

  // Reserve format areas + dark module
  for (let i = 0; i <= 8; i++) {
    if (i !== 6) {
      setFunc(8, i, false);
      setFunc(i, 8, false);
    }
  }
  for (let i = size - 8; i < size; i++) {
    setFunc(8, i, false);
    setFunc(i, 8, false);
  }
  setFunc(size - 8, 8, true);

  // Place data bits in zigzag columns
  const codewords = buildCodewords(bytes, spec);
  let bitIdx = 0;
  const totalBits = codewords.length * 8;
  let upward = true;
  for (let right = size - 1; right >= 1; right -= 2) {
    if (right === 6) right = 5;
    for (let step = 0; step < size; step++) {
      const r = upward ? size - 1 - step : step;
      for (let dx = 0; dx < 2; dx++) {
        const c = right - dx;
        if (isFunc[r][c]) continue;
        let bit = 0;
        if (bitIdx < totalBits) {
          bit = (codewords[bitIdx >>> 3] >>> (7 - (bitIdx & 7))) & 1;
          bitIdx++;
        }
        grid[r][c] = bit;
      }
    }
    upward = !upward;
  }

  // Apply mask 0: (r + c) % 2 === 0 (clean, balanced pattern for short alphanumeric payloads)
  const mask = 0;
  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      if (!isFunc[r][c] && (r + c) % 2 === 0) {
        grid[r][c] ^= 1;
      }
    }
  }

  // Write 15-bit format info for ECC M + mask 0
  const fmt = FORMAT_BITS_M[mask];
  const bitAt = (i) => (fmt >>> i) & 1;
  for (let i = 0; i <= 5; i++) grid[8][i] = bitAt(14 - i);
  grid[8][7] = bitAt(8);
  grid[8][8] = bitAt(7);
  grid[7][8] = bitAt(6);
  for (let i = 0; i <= 5; i++) grid[5 - i][8] = bitAt(5 - i);
  for (let i = 0; i <= 6; i++) grid[size - 1 - i][8] = bitAt(14 - i);
  for (let i = 0; i <= 7; i++) grid[8][size - 8 + i] = bitAt(7 - i);

  return { size, modules: grid.map((row) => Array.from(row, (v) => v === 1)) };
}

export function qrSvgPaths(matrix) {
  const parts = [];
  for (let r = 0; r < matrix.size; r++) {
    for (let c = 0; c < matrix.size; c++) {
      if (matrix.modules[r][c]) {
        parts.push(`M${c},${r}h1v1h-1z`);
      }
    }
  }
  return parts.join('');
}
