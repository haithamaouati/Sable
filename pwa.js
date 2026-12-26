// Registers the worker, then hands it everything this page already loaded (including CDN modules).
export async function goOffline() {
  if (!navigator.serviceWorker) return;
  try {
    await navigator.serviceWorker.register(new URL('../sw.js', import.meta.url));
    const { active } = await navigator.serviceWorker.ready;
    active?.postMessage({ cache: performance.getEntriesByType('resource').map(e => e.name) });
  } catch { /* offline support is optional */ }
}
