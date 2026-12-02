// Small drawn icons (SVG strings) for the drawing screen. `c` = the current colour where it matters.
const svg = (body, size = 30) => `<svg width="${size}" height="${size}" viewBox="0 0 24 24" aria-hidden="true">${body}</svg>`;

export const toolIcon = (tool, c = "#ff5a5f", size) => svg({
  brush: `<path d="M21.2 2.8c-1.4-.6-7.6 5.2-10.3 8.6l2.2 2.2c3.4-2.7 9.2-8.9 8.6-10.3z" fill="#eceaff"/>
          <path d="M9.7 12.6c-2.2 0-3.7 1.5-3.7 3.4 0 1.7-1 2.7-2.6 3.3 1 .9 2.7 1.6 4.4 1.6 2.9 0 4.4-2.1 4.4-4.2z" fill="${c}" stroke="#eceaff" stroke-width="1.1"/>`,
  erase: `<path d="M14.2 3.4l6.4 6.4-8.4 8.4-6.4-6.4z" fill="#ff8fb1"/>
          <path d="M5.8 11.8l6.4 6.4-2 2H6.6l-3.4-3.4z" fill="#eceaff"/><path d="M11 20.2h9" stroke="#eceaff" stroke-width="1.6" stroke-linecap="round"/>`,
  strokeErase: `<circle cx="6" cy="7" r="2.6" fill="none" stroke="#eceaff" stroke-width="1.8"/><circle cx="6" cy="17" r="2.6" fill="none" stroke="#eceaff" stroke-width="1.8"/>
          <path d="M8.2 8.4L20 17M8.2 15.6L20 7" stroke="#eceaff" stroke-width="1.8" stroke-linecap="round"/>`,
  fill: `<path d="M5 9.5l6.5-6.5 7.5 7.5-6.5 6.5c-1 1-2.5 1-3.5 0L5 13c-1-1-1-2.5 0-3.5z" fill="#eceaff"/>
          <path d="M5.2 10.8h13.4l-6.1 6.2c-1 1-2.5 1-3.5 0z" fill="${c}"/><path d="M20.5 13.5s-1.8 2.5-1.8 3.6a1.8 1.8 0 0 0 3.6 0c0-1.1-1.8-3.6-1.8-3.6z" fill="${c}" stroke="#eceaff" stroke-width=".9"/>`,
  shape: `<rect x="3" y="3" width="11" height="11" rx="2" fill="none" stroke="#eceaff" stroke-width="2"/>
          <circle cx="15" cy="15" r="6" fill="${c}" fill-opacity=".85" stroke="#eceaff" stroke-width="1.4"/>`,
}[tool] || "", size);

export const FLAME = (fill = "#fff", size = 26) => svg(
  `<path fill="${fill}" d="M12 2c1 4 6.5 6 6.5 12.2a6.5 6.5 0 0 1-13 0c0-3.2 2-5.3 3.2-6.3 0 2 1 3.3 2.2 3.4C9.8 7.3 11 4.4 12 2z"/>`, size);
export const SNOW = (stroke = "#fff", size = 26) => svg(
  `<g fill="none" stroke="${stroke}" stroke-width="2" stroke-linecap="round"><path d="M12 2v20M3.3 7l17.4 10M3.3 17l17.4-10"/>
   <path d="M9 3.8l3 2.2 3-2.2M9 20.2l3-2.2 3 2.2M3.6 10.6l3.4-1.4-.5-3.6M20.4 13.4L17 14.8l.5 3.6M3.6 13.4L7 14.8l-.5 3.6M20.4 10.6L17 9.2l.5-3.6"/></g>`, size);
