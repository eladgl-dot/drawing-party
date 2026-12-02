// Fill bucket. Pure: no DOM. The tablet floods its 1920x1080 picture once and sends the result
// as a run list, so the TV paints exactly the same pixels.

/** Scanline flood fill. rgba: Uint8ClampedArray (w*h*4). Returns Uint8Array mask (1 = fill). */
export function floodFill(rgba, w, h, sx, sy, tol = 40) {
  const mask = new Uint8Array(w * h);
  sx = Math.floor(sx); sy = Math.floor(sy);
  if (sx < 0 || sy < 0 || sx >= w || sy >= h) return mask;
  const s = (sy * w + sx) * 4;
  const r0 = rgba[s], g0 = rgba[s + 1], b0 = rgba[s + 2];
  const same = (p) => {
    const i = p * 4;
    return Math.abs(rgba[i] - r0) <= tol && Math.abs(rgba[i + 1] - g0) <= tol && Math.abs(rgba[i + 2] - b0) <= tol;
  };
  const stack = [sx, sy];
  while (stack.length) {
    const y = stack.pop(), x0 = stack.pop();
    let x = x0;
    const row = y * w;
    if (mask[row + x] || !same(row + x)) continue;
    while (x > 0 && !mask[row + x - 1] && same(row + x - 1)) x--;
    let upOpen = false, downOpen = false;
    for (; x < w && !mask[row + x] && same(row + x); x++) {
      mask[row + x] = 1;
      if (y > 0) {
        const p = row - w + x, ok = !mask[p] && same(p);
        if (ok && !upOpen) stack.push(x, y - 1);
        upOpen = ok;
      }
      if (y < h - 1) {
        const p = row + w + x, ok = !mask[p] && same(p);
        if (ok && !downOpen) stack.push(x, y + 1);
        downOpen = ok;
      }
    }
  }
  return mask;
}

/** Grow the mask by one pixel (4 directions), so the fill tucks under anti-aliased line edges. */
export function dilate(mask, w, h) {
  const out = new Uint8Array(mask);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (!mask[y * w + x]) continue;
      if (x > 0) out[y * w + x - 1] = 1;
      if (x < w - 1) out[y * w + x + 1] = 1;
      if (y > 0) out[(y - 1) * w + x] = 1;
      if (y < h - 1) out[(y + 1) * w + x] = 1;
    }
  }
  return out;
}

/** Mask → "y:x+len,x+len;y:..." in base 36. */
export function encodeRuns(mask, w, h) {
  const rows = [];
  for (let y = 0; y < h; y++) {
    const runs = [];
    let x = 0;
    while (x < w) {
      if (!mask[y * w + x]) { x++; continue; }
      const start = x;
      while (x < w && mask[y * w + x]) x++;
      runs.push(start.toString(36) + "+" + (x - start).toString(36));
    }
    if (runs.length) rows.push(y.toString(36) + ":" + runs.join(","));
  }
  return rows.join(";");
}

/** Encoded string → [[y, x, len], ...]. */
export function decodeRuns(str) {
  const out = [];
  if (!str) return out;
  for (const row of str.split(";")) {
    const [ys, rest] = row.split(":");
    const y = parseInt(ys, 36);
    for (const r of rest.split(",")) {
      const [xs, ls] = r.split("+");
      out.push([y, parseInt(xs, 36), parseInt(ls, 36)]);
    }
  }
  return out;
}

export function runsContain(runs, x, y) {
  x = Math.floor(x + 1e-6); y = Math.floor(y + 1e-6);   // 451/900*900 = 450.99999…
  return runs.some(([ry, rx, len]) => ry === y && x >= rx && x < rx + len);
}
