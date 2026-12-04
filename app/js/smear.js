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
