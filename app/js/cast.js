// Google Cast sender (Chrome on Android / desktop). The <google-cast-launcher> button opens
// Chrome's own device pop-up, which lists the Cast devices on the local Wi-Fi.
// When a session starts we tell the receiver (DashCast) to open our TV page.
import { dashcastMessage } from "./core.js";

const SENDER_SDK = "https://www.gstatic.com/cv/js/sender/v1/cast_sender.js?loadCastFramework=1";

/**
 * onStatus(state, detail): state is
 *   "loading" | "unavailable" (not Chrome / no SDK) | "no-devices" | "ready" |
 *   "connecting" | "casting" (detail = TV name) | "error" (detail = message)
 */
export function initCast({ appId, namespace, getUrl, getForce = () => false, onStatus }) {
  let context = null;
  onStatus("loading");

  const sendPage = () => {
    const session = context && context.getCurrentSession();
    if (!session) return Promise.resolve(false);
    return session.sendMessage(namespace, dashcastMessage(getUrl(), getForce())).then(
      () => { onStatus("casting", session.getCastDevice().friendlyName); return true; },
      (err) => { onStatus("error", String(err && (err.description || err.code || err))); return false; },
    );
  };

  window.__onGCastApiAvailable = (available) => {
    if (!available || !window.cast || !cast.framework) { onStatus("unavailable"); return; }
    const f = cast.framework;
    context = f.CastContext.getInstance();
    context.setOptions({
      receiverApplicationId: appId,
      autoJoinPolicy: chrome.cast.AutoJoinPolicy.ORIGIN_SCOPED,
    });
    context.addEventListener(f.CastContextEventType.CAST_STATE_CHANGED, (e) => {
      if (e.castState === f.CastState.NO_DEVICES_AVAILABLE) onStatus("no-devices");
      else if (e.castState === f.CastState.NOT_CONNECTED) onStatus("ready");
      else if (e.castState === f.CastState.CONNECTING) onStatus("connecting");
    });
    context.addEventListener(f.CastContextEventType.SESSION_STATE_CHANGED, (e) => {
      const S = f.SessionState;
      if (e.sessionState === S.SESSION_STARTED) sendPage();
      else if (e.sessionState === S.SESSION_RESUMED) {
        // Tablet page reopened while the TV still shows our page: just report it (no reload on the TV).
        const session = context.getCurrentSession();
        onStatus("casting", session ? session.getCastDevice().friendlyName : "");
      }
      else if (e.sessionState === S.SESSION_START_FAILED) onStatus("error", "start failed");
      else if (e.sessionState === S.SESSION_ENDED) onStatus("ready");
    });
  };

  const sc = document.createElement("script");
  sc.src = SENDER_SDK;
  sc.onerror = () => onStatus("unavailable");
  document.head.append(sc);

  return {
    resend: sendPage,
    isCasting: () => !!(context && context.getCurrentSession()),
    stop: () => context && context.endCurrentSession(true),
  };
}
