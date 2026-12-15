// Pure, local-only frame analysis for camera-assisted face framing & visibility checking.
//
// PRIVACY & HONESTY INVARIANTS:
// - Runs 100% locally in-memory on transient downscaled RGBA pixels (e.g. 96x72).
// - Discards pixel data immediately; NEVER stores, serializes, snapshots, or transmits images.
// - Checks face PRESENCE, LIGHTING, CENTERING, and STABILITY inside the oval guide.
// - Inclusive across ALL skin tones (uses multi-band YCbCr + luminance-adaptive warm chrominance
//   combined with facial structure contrast, oval-vs-background separation, and bilateral symmetry).
// - NEVER claims real facial identity recognition.

/**
 * Evaluates a downscaled RGBA image buffer (e.g. 96x72) against the ATM oval framing guide.
 * Returns { ok, reason, metrics } where reason is one of:
 *   'ok' | 'too_dark' | 'too_bright' | 'no_face' | 'off_center' | 'too_flat'
 */
export function analyzeFaceFrame(rgba, width, height) {
  if (!rgba || !width || !height || rgba.length < width * height * 4) {
    return { ok: false, reason: 'no_frame', metrics: {} };
  }

  // Oval guide matches the SVG ellipse (cx=0.5, cy=0.48, rx=0.22, ry=0.33 of viewport).
  const cx = width * 0.5;
  const cy = height * 0.48;
  const rx = width * 0.22;
  const ry = height * 0.33;

  let ovalCount = 0;
  let ovalLumaSum = 0;
  let ovalLumaSqSum = 0;
  let ovalSkinCount = 0;
  let ovalEdgeSum = 0;

  let leftLumaSum = 0;
  let leftCount = 0;
  let rightLumaSum = 0;
  let rightCount = 0;

  let bgCount = 0;
  let bgSkinCount = 0;
  let bgR = 0;
  let bgG = 0;
  let bgB = 0;
  let ovalR = 0;
  let ovalG = 0;
  let ovalB = 0;

  // Center-of-mass of skin/foreground pixels inside a wider search box to detect off-center faces
  let skinXSum = 0;
  let skinYSum = 0;
  let wideSkinCount = 0;

  const lumaAt = (px, py) => {
    const idx = (py * width + px) * 4;
    return 0.299 * rgba[idx] + 0.587 * rgba[idx + 1] + 0.114 * rgba[idx + 2];
  };

  // Multi-tone human skin chrominance check in YCbCr (inclusive of fair, olive, brown, and deep dark skin).
  const isHumanSkinTone = (r, g, b, y) => {
    if (y < 22 || y > 245) return false;
    const cb = 128 - 0.168736 * r - 0.331264 * g + 0.5 * b;
    const cr = 128 + 0.5 * r - 0.418688 * g - 0.081312 * b;
    // Standard YCbCr band + extended dark-skin warm chrominance tolerance
    const standardBand = cb >= 75 && cb <= 130 && cr >= 131 && cr <= 178;
    const deepToneBand = y < 95 && cb >= 82 && cb <= 132 && cr >= 127 && cr <= 170 && r >= g - 4 && r >= b;
    return standardBand || deepToneBand;
  };

  for (let y = 1; y < height - 1; y++) {
    for (let x = 1; x < width - 1; x++) {
      const idx = (y * width + x) * 4;
      const r = rgba[idx];
      const g = rgba[idx + 1];
      const b = rgba[idx + 2];
      const luma = 0.299 * r + 0.587 * g + 0.114 * b;
      const skin = isHumanSkinTone(r, g, b, luma);

      const dx = (x - cx) / rx;
      const dy = (y - cy) / ry;
      const distSq = dx * dx + dy * dy;

      if (distSq <= 1.0) {
        ovalCount++;
        ovalLumaSum += luma;
        ovalLumaSqSum += luma * luma;
        ovalR += r;
        ovalG += g;
        ovalB += b;
        if (skin) ovalSkinCount++;

        // Local gradient magnitude (facial features like eyes, brows, nose, mouth create rich internal texture)
        const gx = Math.abs(lumaAt(x + 1, y) - lumaAt(x - 1, y));
        const gy = Math.abs(lumaAt(x, y + 1) - lumaAt(x, y - 1));
        ovalEdgeSum += gx + gy;

        if (x < cx) {
          leftLumaSum += luma;
          leftCount++;
        } else {
          rightLumaSum += luma;
          rightCount++;
        }
      } else if (distSq >= 2.2) {
        bgCount++;
        bgR += r;
        bgG += g;
        bgB += b;
        if (skin) bgSkinCount++;
      }

      if (skin && x >= width * 0.12 && x <= width * 0.88 && y >= height * 0.08 && y <= height * 0.92) {
        skinXSum += x;
        skinYSum += y;
        wideSkinCount++;
      }
    }
  }

  if (!ovalCount || !bgCount) {
    return { ok: false, reason: 'no_frame', metrics: {} };
  }

  const ovalLuma = ovalLumaSum / ovalCount;
  const ovalVariance = Math.max(0, ovalLumaSqSum / ovalCount - ovalLuma * ovalLuma);
  const ovalStdDev = Math.sqrt(ovalVariance);
  const ovalSkinRatio = ovalSkinCount / ovalCount;
  const bgSkinRatio = bgSkinCount / bgCount;
  const ovalEdgeMean = ovalEdgeSum / ovalCount;

  // Color distance between oval subject and surrounding background
  const colorSep =
    Math.abs(ovalR / ovalCount - bgR / bgCount) +
    Math.abs(ovalG / ovalCount - bgG / bgCount) +
    Math.abs(ovalB / ovalCount - bgB / bgCount);

  const symmetryDiff =
    leftCount && rightCount ? Math.abs(leftLumaSum / leftCount - rightLumaSum / rightCount) : 0;

  const skinCenterOffsetX = wideSkinCount > 25 ? Math.abs(skinXSum / wideSkinCount - cx) / width : 0;
  const skinCenterOffsetY = wideSkinCount > 25 ? Math.abs(skinYSum / wideSkinCount - cy) / height : 0;

  const metrics = {
    ovalLuma: Math.round(ovalLuma),
    ovalStdDev: Math.round(ovalStdDev * 10) / 10,
    ovalSkinRatio: Math.round(ovalSkinRatio * 100) / 100,
    bgSkinRatio: Math.round(bgSkinRatio * 100) / 100,
    ovalEdgeMean: Math.round(ovalEdgeMean * 10) / 10,
    colorSep: Math.round(colorSep),
    symmetryDiff: Math.round(symmetryDiff),
  };

  // 1. Lighting bounds
  if (ovalLuma < 28) return { ok: false, reason: 'too_dark', metrics };
  if (ovalLuma > 240) return { ok: false, reason: 'too_bright', metrics };

  // 2. Reject flat/blank surfaces (empty wall, covered lens, uniform card, featureless background)
  if (ovalStdDev < 10 || ovalEdgeMean < 6.5) {
    return { ok: false, reason: 'too_flat', metrics };
  }

  // 3. Detect off-center face (skin cluster exists in frame, but outside the oval guide)
  if (ovalSkinRatio < 0.16 && wideSkinCount > ovalCount * 0.25 && (skinCenterOffsetX > 0.14 || skinCenterOffsetY > 0.16)) {
    return { ok: false, reason: 'off_center', metrics };
  }

  // 4. Require face presence inside oval:
  //    Either clear human skin-tone coverage inside the oval (higher than background clutter),
  //    OR strong subject-vs-background separation + balanced facial structure (for unusual lighting/monochrome cams).
  const hasSkinSubject = ovalSkinRatio >= 0.2 && ovalSkinRatio >= bgSkinRatio * 0.85;
  const hasStrongCenteredSubject = colorSep >= 38 && ovalStdDev >= 20 && ovalEdgeMean >= 11 && symmetryDiff <= 45;

  if (!hasSkinSubject && !hasStrongCenteredSubject) {
    return { ok: false, reason: 'no_face', metrics };
  }

  // 5. Reject severely skewed/half-cut-off framing
  if (symmetryDiff > 72 && ovalSkinRatio < 0.35) {
    return { ok: false, reason: 'off_center', metrics };
  }

  return { ok: true, reason: 'ok', metrics };
}

/**
 * Evaluates a native FaceDetector bounding box against the viewport oval guide.
 */
export function evaluateFaceBox(box, videoWidth, videoHeight) {
  if (!box || !videoWidth || !videoHeight) return { ok: false, reason: 'no_face' };
  const cx = (box.x + box.width / 2) / videoWidth;
  const cy = (box.y + box.height / 2) / videoHeight;
  const relW = box.width / videoWidth;
  const relH = box.height / videoHeight;

  if (relW < 0.14 || relH < 0.18) return { ok: false, reason: 'too_far' };
  if (relW > 0.85 || relH > 0.92) return { ok: false, reason: 'too_close' };
  if (Math.abs(cx - 0.5) > 0.22 || Math.abs(cy - 0.48) > 0.24) return { ok: false, reason: 'off_center' };
  return { ok: true, reason: 'ok' };
}
