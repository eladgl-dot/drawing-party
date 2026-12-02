// App version and updates.
// VERSION is stamped by the GitHub deploy (.github/workflows/pages.yml) as "<base>.<build>", e.g. 0.3.57;
// "dev" when running from the project folder. version.json holds the same value and is read with no cache,
// so an open app can see that a newer version was deployed.
export const VERSION = "dev";   // @stamp

/** The version currently on the server, or null when offline. */
export async function serverVersion() {
  try {
    const r = await fetch(new URL("../version.json", import.meta.url).href + "?t=" + Date.now(), { cache: "no-store" });
    if (!r.ok) return null;
    return (await r.json()).version || null;
  } catch { return null; }
}

/** Throw away every cached file and the service worker, then load the page again from the server. */
export async function hardRefresh() {
  try {
    const regs = (await navigator.serviceWorker?.getRegistrations()) || [];
    await Promise.all(regs.map((r) => r.unregister()));
  } catch {}
  try { await Promise.all((await caches.keys()).map((k) => caches.delete(k))); } catch {}
  const u = new URL(location.href);
  u.searchParams.set("v", Date.now().toString(36));        // a new address skips the browser's own cache too
  location.replace(u.href);
}

/** Register the service worker (installable app + offline start). Skipped when testing from the folder. */
export function registerServiceWorker() {
  if (!("serviceWorker" in navigator) || VERSION === "dev") return;
  navigator.serviceWorker.register(new URL("../sw.js", import.meta.url).href).catch((e) => console.warn("sw", e));
}
