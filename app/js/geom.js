// Shapes and hit testing. Pure: no DOM. Coordinates are 0..1 unless "model px" is said.
import { runsContain } from "./fill.js";

export const MODEL_W = 1920, MODEL_H = 1080;  // size of the shared ink layer (TV native)

/** Outline points of a shape dragged from corner (x0,y0) to (x1,y1). Closed shapes repeat the first point. */
export function shapeOutline(shape, [x0, y0, x1, y1]) {
  if (shape === "line") return [[x0, y0], [x1, y1]];
  if (shape === "rect") return [[x0, y0], [x1, y0], [x1, y1], [x0, y1], [x0, y0]];
  if (shape === "tri") return [[(x0 + x1) / 2, y0], [x1, y1], [x0, y1], [(x0 + x1) / 2, y0]];
  // ellipse inside the box (a circle when the box is square in model pixels)
  const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, rx = Math.abs(x1 - x0) / 2, ry = Math.abs(y1 - y0) / 2;
  const pts = [];
  for (let i = 0; i <= 48; i++) {
    const t = (i / 48) * Math.PI * 2;
    pts.push([cx + rx * Math.cos(t), cy + ry * Math.sin(t)]);
  }
  return pts;
}

/** Distance from (x,y) to a polyline; all in the same units. */
export function distToPolyline(x, y, pts) {
  if (pts.length === 1) return Math.hypot(x - pts[0][0], y - pts[0][1]);
  let best = Infinity;
  for (let i = 1; i < pts.length; i++) {
    const [ax, ay] = pts[i - 1], [bx, by] = pts[i];
    const dx = bx - ax, dy = by - ay, len2 = dx * dx + dy * dy;
    const t = len2 ? Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / len2)) : 0;
    best = Math.min(best, Math.hypot(x - (ax + t * dx), y - (ay + t * dy)));
  }
  return best;
}

const toPx = (pts) => pts.map(([x, y]) => [x * MODEL_W, y * MODEL_H]);

/** Does a stroke-eraser touch at (x,y) (0..1) hit this item? tol in model px. */
export function hitItem(item, x, y, tol = 12) {
  const px = x * MODEL_W, py = y * MODEL_H;
  if (item.type === "stroke") {
    if (item.tool !== "brush" || !item.pts.length) return false;
    return distToPolyline(px, py, toPx(item.pts)) <= (item.w * MODEL_W) / 2 + tol;
  }
  if (item.type === "shape") {
    return distToPolyline(px, py, toPx(shapeOutline(item.shape, item.a))) <= (item.w * MODEL_W) / 2 + tol;
  }
  if (item.type === "fill") return runsContain(item.runs, px, py);
  return false;
}
