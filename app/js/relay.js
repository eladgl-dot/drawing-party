// Live relay between the tablet (role "tablet") and the TV page (role "viewer").
// Same interface for both back ends:
//   relay.send(msg)           tablet only: drawing operations, see ops.js
//   relay.onMessage(cb)       viewer: called for every message, in order (also for old ones on connect)
//   relay.now()               server-synced clock in ms (for lag measurement)
//   relay.mode                "firebase" | "local"
// Firebase path: sessions/{sid}/owner (uid of the tablet), sessions/{sid}/live/{pushId} = msg.
// The secret word is never sent through here.

const FB = "https://www.gstatic.com/firebasejs/10.14.1/";

export async function createRelay({ sessionId, role, firebaseConfig }) {
  if (!firebaseConfig || new URLSearchParams(location.search).has("local")) {
    return localRelay(sessionId);
  }
  return firebaseRelay({ sessionId, role, firebaseConfig });
}

function localRelay(sessionId) {
  const ch = new BroadcastChannel("dp-" + sessionId);
  const subs = [];
  ch.onmessage = (e) => subs.forEach((cb) => cb(e.data));
  return {
    mode: "local",
    sessionId,
    send: (msg) => ch.postMessage(msg),
    onMessage: (cb) => subs.push(cb),
    now: () => Date.now(),
  };
}

async function firebaseRelay({ sessionId, role, firebaseConfig }) {
  const [{ initializeApp }, authMod, db] = await Promise.all([
    import(FB + "firebase-app.js"),
    import(FB + "firebase-auth.js"),
    import(FB + "firebase-database.js"),
  ]);
  const app = initializeApp(firebaseConfig);
  // The TV page runs inside DashCast's iframe, where stored sign-in may be blocked: keep it in memory.
  const auth = role === "viewer"
    ? authMod.initializeAuth(app, { persistence: authMod.inMemoryPersistence })
    : authMod.getAuth(app);
  const cred = await authMod.signInAnonymously(auth);
  const uid = cred.user.uid;
  const database = db.getDatabase(app);
  const base = `sessions/${sessionId}`;

  let offset = 0;
  db.onValue(db.ref(database, ".info/serverTimeOffset"), (s) => { offset = s.val() || 0; });

  if (role === "tablet") {
    const ownerRef = db.ref(database, base + "/owner");
    const owner = (await db.get(ownerRef)).val();
    if (owner && owner !== uid) {
      const err = new Error("session-owned-by-other-device");
      err.code = "owned";
      throw err;
    }
    if (!owner) await db.set(ownerRef, uid);
  }

  const liveRef = db.ref(database, base + "/live");
  const subs = [];
  if (role === "viewer") {
    db.onChildAdded(liveRef, (s) => subs.forEach((cb) => cb(s.val())));
    db.onChildRemoved(liveRef, () => {}); // keeps the listener stable after a clear
  }

  return {
    mode: "firebase",
    sessionId,
    uid,
    // History is kept (a "clear" can be undone, a reconnecting TV replays everything).
    // Phase 3 gives each turn its own path, so the list stays short.
    send: (msg) => db.push(liveRef, msg),
    onMessage: (cb) => subs.push(cb),
    now: () => Date.now() + offset,
  };
}
