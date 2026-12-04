// QR code as a canvas (round 8: scan to download a drawing's fast-forward video). Uses the vendored qrcode-generator.
import qrcode from "./vendor/qrcode.js";

/** A canvas of about `size` px with the QR code for `text` (dark on white, with a quiet zone). */
export function qrCanvas(text, size = 200) {
  const q = qrcode(0, "M");
  q.addData(text, "Byte");
  q.make();
  const n = q.getModuleCount(), quiet = 2, cells = n + quiet * 2;
  const cell = Math.max(1, Math.floor(size / cells));
  const c = document.createElement("canvas");
  c.width = c.height = cell * cells;
  const x = c.getContext("2d");
  x.fillStyle = "#fff"; x.fillRect(0, 0, c.width, c.height);
  x.fillStyle = "#000";
  for (let r = 0; r < n; r++) for (let k = 0; k < n; k++) if (q.isDark(r, k)) x.fillRect((k + quiet) * cell, (r + quiet) * cell, cell, cell);
  c.className = "qr";
  return c;
}
