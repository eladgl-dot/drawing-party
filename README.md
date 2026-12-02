# מסיבת ציורים – Drawing Party

A Hebrew (RTL) drawing party game: one player draws on a tablet, everyone watches live on the TV through Google Cast. Plain HTML/JS on GitHub Pages, Firebase Realtime Database as the live relay.

## Run locally
```
python -m http.server 8766 --bind 127.0.0.1 --directory app
```
- Tablet: http://127.0.0.1:8766/
- TV page: the "open TV screen" link on the tablet page.
- Without a Firebase config (`app/config.js`), both pages talk through the browser only (same browser, "local" mode). Add `?local` to force it.

## Cast
The tablet's Cast button opens Chrome's device list. The TV runs DashCast (a free published receiver, app ID in `app/config.js`), which opens `viewer.html` for this tablet's session. Works from Chrome on Android; not from iOS.

## One-time Firebase step
Realtime Database → **Rules** → paste `database.rules.json` → **Publish**.

## Tests
`node --test tests/logic.test.mjs`

## Files
- `app/` – everything that is published (`index.html` tablet, `viewer.html` TV, `config.js`, `js/`)
- `app/js/core.js` – pure helpers (unit tested)
- `app/js/relay.js` – Firebase / local relay, `render.js` – drawing, `cast.js` – Cast sender
- `database.rules.json` – security rules to paste into the console
