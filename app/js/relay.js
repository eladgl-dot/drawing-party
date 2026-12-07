// Live link between the tablet (role "tablet") and the TV page (role "viewer").
// Same interface for both back ends:
//   relay.sendOp(cv, msg)        tablet: a drawing operation (ops.js) on canvas `cv` (one canvas per word)
//   relay.watchCanvas(cv, cb)    viewer: cb(msg) for every op of that canvas, old ones first; returns stop()
//   relay.loadCanvas(cv)         all ops of a canvas once (Promise<msg[]>); local mode: tablet's memory only
//   relay.clearCanvases()        tablet: delete all stored drawings of this session (new run)
//   relay.listCanvases() / removeCanvases(ids)   tablet: canvas ids of this session / delete some (round 14 cleanup)
//   relay.setState(state)        tablet: the small game state the TV shows (never the secret word mid-turn)
//   relay.onState(cb)            viewer: cb(state) now and on every change
//   relay.loadState()            tablet: the stored state (Promise), to resume after a reload
//   relay.now()                  server-synced clock in ms (timers, lag)
//   relay.onError(cb)            a write failed (e.g. refused by the database rules)
//   relay.onConnection(cb)       cb(true|false) when the connection to the server comes and goes
//   relay.mode                   "firebase" | "local"
// Firebase paths: sessions/{sid}/owner, sessions/{sid}/state, sessions/{sid}/canvas/{cv}/{pushId}

const FB = "https://www.gstatic.com/firebasejs/10.14.1/";

export async function createRelay({ sessionId, role, firebaseConfig }) {
  if (!firebaseConfig || new URLSearchParams(location.search).has("local")) {
    return localRelay(sessionId, role);
  }
  return firebaseRelay({ sessionId, role, firebaseConfig });
}

// ---------- local mode: tablet and TV pages in the same browser (testing without Firebase) ----------
function localRelay(sessionId, role) {
  const ch = new BroadcastChannel("dp-" + sessionId);
  const opSubs = new Set(), stateSubs = [];
  const canvases = new Map();          // tablet: cv -> msgs (answers a TV that opens late)
  let state = null;
  ch.onmessage = ({ data }) => {
    if (data.k === "op") opSubs.forEach((s) => s.cv === data.cv && (s.backlog ? s.queue.push(data.msg) : s.cb(data.msg)));
    else if (data.k === "state") { state = data.state; stateSubs.forEach((cb) => cb(state)); }
    else if (data.k === "hello" && role === "tablet") {
      if (state) ch.postMessage({ k: "state", state });
    } else if (data.k === "need" && role === "tablet") {
      ch.postMessage({ k: "canvas", cv: data.cv, msgs: canvases.get(data.cv) || [] });
    } else if (data.k === "canvas") opSubs.forEach((s) => s.cv === data.cv && s.backlog && s.backlog(data.msgs));
  };
  if (role === "viewer") setTimeout(() => ch.postMessage({ k: "hello" }), 0);
  return {
    mode: "local",
    sessionId,
    sendOp(cv, msg) {
      if (!canvases.has(cv)) canvases.set(cv, []);
      canvases.get(cv).push(msg);
      ch.postMessage({ k: "op", cv, msg });
      return Promise.resolve();
    },
    watchCanvas(cv, cb) {
      // Live ops that arrive before the tablet's answer are already in that answer (one sender keeps order):
      // hold them, and drop them when the answer comes. No tablet answers → use them after a moment.
      const sub = { cv, cb, backlog: null, queue: [] };
      sub.backlog = (msgs) => { sub.backlog = null; sub.queue = []; msgs.forEach(cb); };
      setTimeout(() => { if (sub.backlog) { sub.backlog = null; sub.queue.forEach(cb); sub.queue = []; } }, 1500);
      opSubs.add(sub);
      ch.postMessage({ k: "need", cv });
      return () => opSubs.delete(sub);
    },
    loadCanvas: (cv) => Promise.resolve([...(canvases.get(cv) || [])]),
    clearCanvases() { canvases.clear(); return Promise.resolve(); },
    listCanvases: () => Promise.resolve([...canvases.keys()]),
    removeCanvases(ids) { ids.forEach((id) => canvases.delete(id)); return Promise.resolve(); },
    setState(s) { state = s; ch.postMessage({ k: "state", state: s }); return Promise.resolve(); },
    onState(cb) { stateSubs.push(cb); if (state) cb(state); },
    loadState: () => Promise.resolve(null),
    onError: () => {},
    onConnection: (cb) => cb(true),
    now: () => Date.now(),
  };
}

// ---------- Firebase Realtime Database ----------
async function firebaseRelay({ sessionId, role, firebaseConfig }) {
  const [{ initializeApp }, authMod, db] = await Promise.all([
    import(FB + "firebase-app.js"),
    import(FB + "firebase-auth.js"),
    import(FB + "firebase-database.js"),
  ]);
  const app = initializeApp(firebaseConfig);
  // The TV page may run inside DashCast's iframe, where stored sign-in can be blocked: keep it in memory.
  const auth = role === "viewer"
    ? authMod.initializeAuth(app, { persistence: authMod.inMemoryPersistence })
    : authMod.getAuth(app);
  const cred = await authMod.signInAnonymously(auth);
  const uid = cred.user.uid;
  const database = db.getDatabase(app);
  const base = `sessions/${sessionId}`;
  const ref = (p) => db.ref(database, `${base}/${p}`);

  let offset = 0;
  db.onValue(db.ref(database, ".info/serverTimeOffset"), (s) => { offset = s.val() || 0; });
  const errSubs = [], connSubs = [];
  db.onValue(db.ref(database, ".info/connected"), (s) => connSubs.forEach((cb) => cb(!!s.val())));
  const fail = (e) => { errSubs.forEach((cb) => cb(e)); };
  const guard = (fn) => {
    try { return fn().catch(fail); } catch (e) { fail(e); return Promise.resolve(); }   // bad data throws early
  };

  if (role === "tablet") {
    const owner = (await db.get(ref("owner"))).val();
    if (owner && owner !== uid) {
      const err = new Error("session-owned-by-other-device");
      err.code = "owned";
      throw err;
    }
    if (!owner) await db.set(ref("owner"), uid);
  }

  return {
    mode: "firebase",
    sessionId,
    uid,
    sendOp: (cv, msg) => guard(() => db.push(ref(`canvas/${cv}`), msg)),
    watchCanvas(cv, cb) {
      return db.onChildAdded(ref(`canvas/${cv}`), (s) => cb(s.val()));   // returns the unsubscribe function
    },
    async loadCanvas(cv) {
      const out = [];
      (await db.get(ref(`canvas/${cv}`))).forEach((c) => { out.push(c.val()); });
      return out;
    },
    clearCanvases: () => db.remove(ref("canvas")),   // rejects on failure: the gallery keeps its list then
    // round 14 cleanup: only the canvas ids (REST "shallow"), not the drawings themselves
    async listCanvases() {
      const token = await auth.currentUser.getIdToken();
      const url = `${String(firebaseConfig.databaseURL).replace(/\/$/, "")}/${base}/canvas.json?shallow=true&auth=${encodeURIComponent(token)}`;
      const r = await fetch(url);
      if (!r.ok) throw new Error("HTTP " + r.status);
      return Object.keys((await r.json()) || {});
    },
    removeCanvases: (ids) => db.update(ref("canvas"), Object.fromEntries(ids.map((id) => [id, null]))),
    setState: (s) => guard(() => db.set(ref("state"), s)),
    onState(cb) { db.onValue(ref("state"), (s) => { if (s.exists()) cb(s.val()); }); },
    loadState: async () => (await db.get(ref("state"))).val(),
    onError: (cb) => errSubs.push(cb),
    onConnection: (cb) => connSubs.push(cb),
    now: () => Date.now() + offset,
  };
}
