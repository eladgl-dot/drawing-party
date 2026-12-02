// Drawing Party settings. Everything here ships to the browser, so nothing here is secret.
// The data is protected by database.rules.json (anonymous sign-in required, one owner per session).

// Firebase: Console → ⚙️ Project settings → General → Your apps → Web app → firebaseConfig.
// Leave null until the Firebase project exists: the app then runs in "local" mode
// (tablet and TV pages in the same browser, linked by BroadcastChannel) for testing.
// Add ?local to the address to force local mode anyway (tests).
export const firebaseConfig = {
  apiKey: "AIzaSyDl03jx9E2onj_BwlQKISy9bJMa2Bx82Ow",
  authDomain: "drawing-party-fb4cf.firebaseapp.com",
  databaseURL: "https://drawing-party-fb4cf-default-rtdb.europe-west1.firebasedatabase.app",
  projectId: "drawing-party-fb4cf",
  storageBucket: "drawing-party-fb4cf.firebasestorage.app",
  messagingSenderId: "737629720907",
  appId: "1:737629720907:web:fe08de3bfc82fac8dfd8ce",
};

// Google Cast receiver. DashCast is a free, already-published receiver that opens a web page
// on the TV (inside an iframe). To switch to our own receiver later, change these two values.
export const CAST_APP_ID = "84912283";
export const CAST_NAMESPACE = "urn:x-cast:com.madmod.dashcast";
