// Drawing Party settings. Everything here ships to the browser, so nothing here is secret.
// The data is protected by database.rules.json (anonymous sign-in required, one owner per session).

// Firebase: Console → ⚙️ Project settings → General → Your apps → Web app → firebaseConfig.
// Leave null until the Firebase project exists: the app then runs in "local" mode
// (tablet and TV pages in the same browser, linked by BroadcastChannel) for testing.
export const firebaseConfig = null;

// Google Cast receiver. DashCast is a free, already-published receiver that opens a web page
// on the TV (inside an iframe). To switch to our own receiver later, change these two values.
export const CAST_APP_ID = "84912283";
export const CAST_NAMESPACE = "urn:x-cast:com.madmod.dashcast";
