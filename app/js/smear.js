// Wiper twist (round 8): the blade drags wet ink to the left. Pure (no DOM), unit tested in tests/round8.test.mjs.
// Works on RGBA pixels (as getImageData gives them) of a vertical strip, columns from right to left.
// Each row has a rag (carry): it takes a share of the paint it passes (`pick`) and lays a little back on every
// pixel (`lay`), drying slowly (`keep`). So a line loses paint and leaves a long trail to its left.
// Owner 35B (strong): one sweep thins a line to about half, three sweeps to about a quarter, trail ~100 px.
// A sweep may be done in one pass or in strips (right strip first): the carry goes on from strip to strip,
// so both give exactly the same picture.
export const SMEAR = { pick: 0.5, lay: 0.025, keep: 0.998 };

/** A fresh rag for H rows: premultiplied r, g, b, a (0..255) per row. */
export const newCarry = (H) => new Float32Array(H * 4);

/** Smear `data` (sw × H RGBA) in place, from its right edge to its left edge, carrying `carry` over. */
export function smearStrip(data, sw, H, carry, { pick, lay, keep } = SMEAR) {
  for (let y = 0; y < H; y++) {
    const c = y * 4;
    let cr = carry[c], cg = carry[c + 1], cb = carry[c + 2], ca = carry[c + 3];
    for (let x = sw - 1; x >= 0; x--) {
      const i = (y * sw + x) * 4, a = data[i + 3];
      if (a === 0 && ca < 0.05) continue;                 // nothing here and a dry rag: nothing changes
      const k = a / 255;
      const pr = data[i] * k, pg = data[i + 1] * k, pb = data[i + 2] * k;   // premultiplied
      // paint moves pixel → rag (pick) and rag → pixel (lay)
      let nr = pr + (cr * lay - pr * pick), ng = pg + (cg * lay - pg * pick), nb = pb + (cb * lay - pb * pick), na = a + (ca * lay - a * pick);
      cr += pr * pick - cr * lay; cg += pg * pick - cg * lay; cb += pb * pick - cb * lay; ca += a * pick - ca * lay;
      if (na > 255) {                                     // a full pixel: the rest stays on the rag
        const f = 255 / na;
        cr += nr * (1 - f); cg += ng * (1 - f); cb += nb * (1 - f); ca += na - 255;
        nr *= f; ng *= f; nb *= f; na = 255;
      }
      cr *= keep; cg *= keep; cb *= keep; ca *= keep;
      if (na < 0.5) { data[i] = data[i + 1] = data[i + 2] = data[i + 3] = 0; continue; }
      data[i] = (nr * 255) / na; data[i + 1] = (ng * 255) / na; data[i + 2] = (nb * 255) / na; data[i + 3] = na;
    }
    carry[c] = cr; carry[c + 1] = cg; carry[c + 2] = cb; carry[c + 3] = ca;
  }
}

// ---------- Cloudy day (round 9): a raindrop makes the ink under it run down ----------
// In each column of the drop's box: some of the ink near the top (where the drop hit) is taken and laid down as a
// streak under it, fading out – a drip. Strongest in the middle of the drop. Empty background has no ink, so a drop
// there changes nothing (owner: "smear ANY line/shape, not the background").
export const DRIP = { w: 22, up: 6, h: 140, hit: 26, take: 0.4, maxLen: 90 };

/** Run the ink down in `data` (w × h RGBA, the drop's box; the drop hit at row `up`). */
export function dripBox(data, w, h, { take, hit, maxLen } = DRIP) {
  const top = Math.min(h, hit);
  for (let x = 0; x < w; x++) {
    const d = (x + 0.5) / w * 2 - 1, k0 = Math.max(0, 1 - d * d);   // 1 in the middle, 0 at the edges
    if (k0 < 0.05) continue;
    let sr = 0, sg = 0, sb = 0, sa = 0, low = -1;
    for (let y = 0; y < top; y++) {                                  // take some ink where the drop hit
      const i = (y * w + x) * 4, a = data[i + 3];
      if (!a) continue;
      const t = a * take * k0, k = t / 255;
      sr += data[i] * k; sg += data[i + 1] * k; sb += data[i + 2] * k; sa += t;
      data[i + 3] = a - t;
      low = y;
    }
    if (sa < 1) continue;
    const r = sr * 255 / sa, g = sg * 255 / sa, b = sb * 255 / sa;
    const a0 = Math.min(235, sa * 0.9), len = Math.min(h - low - 1, Math.round(maxLen * (0.35 + 0.65 * k0) * Math.min(1, sa / 200)));
    for (let j = 1; j <= len; j++) {                                 // lay it down as a fading streak
      const i = ((low + j) * w + x) * 4, src = a0 * (1 - j / (len + 1)) / 255, dst = data[i + 3] / 255;
      const out = src + dst * (1 - src);
      if (out <= 0) continue;
      data[i] = (r * src + data[i] * dst * (1 - src)) / out;
      data[i + 1] = (g * src + data[i + 1] * dst * (1 - src)) / out;
      data[i + 2] = (b * src + data[i + 2] * dst * (1 - src)) / out;
      data[i + 3] = out * 255;
    }
  }
}
