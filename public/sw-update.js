/*
 * Part of the service worker (vite.config.ts → workbox.importScripts).
 *
 * A new version takes over in the background (skipWaiting + clientsClaim), but
 * a page that is already open keeps running the old code until it is reloaded.
 * Someone who opens a shared link with an old cached version then looks at an
 * app that does not know the link. So once an update has taken over, the open
 * windows are reloaded.
 *
 * This has to be done here and not in the page: the browser fetches a new
 * service worker on its own, so it also reaches pages of versions that were
 * built before this existed.
 *
 * The app uses hash routing, and navigating to a URL that differs only in its
 * fragment loads nothing. Hence the `updated` parameter; index.html removes it
 * again before the app starts.
 */
let replacesOlderVersion = false

self.addEventListener('install', () => {
  // On the very first visit there is nothing to reload.
  replacesOlderVersion = self.registration.active !== null
})

self.addEventListener('activate', (event) => {
  if (replacesOlderVersion) event.waitUntil(reloadWindows())
})

async function reloadWindows() {
  await self.clients.claim()
  const windows = await self.clients.matchAll({ type: 'window' })
  for (const client of windows) {
    if (typeof client.navigate !== 'function') continue
    const url = new URL(client.url)
    url.searchParams.set('updated', String(Date.now()))
    // A window that cannot be navigated stays on the old version until it is reloaded by hand.
    client.navigate(url.href).catch(() => {})
  }
}
