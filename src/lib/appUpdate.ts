/**
 * Is a newer version of the app being installed right now?
 *
 * If so, the service worker reloads the page as soon as it has taken over
 * (public/sw-update.js), and anything this version would show about itself,
 * such as "What's new", belongs to the version that comes after the reload.
 */

/** The part of a `ServiceWorkerRegistration` this needs; tests pass a fake. */
export interface UpdatableRegistration {
  installing: unknown
  waiting: unknown
  update(): Promise<unknown>
}

/**
 * How long to wait for the update check. Browsers postpone it while the page
 * is still loading; past this the answer is "no update", and a late one just
 * reloads the page as before.
 */
export const UPDATE_CHECK_TIMEOUT_MS = 4000

export async function updateOnTheWay(
  registration: UpdatableRegistration | undefined,
  timeoutMs: number = UPDATE_CHECK_TIMEOUT_MS,
): Promise<boolean> {
  // No registration: first visit, or a browser or build without a service worker.
  if (!registration) return false
  const found = () => registration.installing != null || registration.waiting != null
  if (found()) return true

  let timer: ReturnType<typeof setTimeout> | undefined
  const timedOut = new Promise<void>((resolve) => {
    timer = setTimeout(resolve, timeoutMs)
  })
  try {
    // Resolves once the browser has compared the published worker with its own.
    await Promise.race([registration.update(), timedOut])
  } catch {
    // Offline or the server cannot be reached: nothing will arrive now.
    return false
  } finally {
    clearTimeout(timer)
  }
  return found()
}

/** The part of a new service worker that `watchForUpdate` needs; tests pass a fake. */
export interface InstallingWorker {
  state: string
  addEventListener(type: 'statechange', listener: () => void): void
}

/** The part of a `ServiceWorkerRegistration` that `watchForUpdate` needs; tests pass a fake. */
export interface WatchableRegistration {
  active: unknown
  installing: InstallingWorker | null
  waiting: InstallingWorker | null
  addEventListener(type: 'updatefound', listener: () => void): void
}

/**
 * How long the reload may take once the new worker is active. Past this the
 * browser evidently does not let the worker reload the page, and the new
 * version simply starts with the next visit.
 */
export const RELOAD_GRACE_MS = 5000

/**
 * Tells the page that it is about to be reloaded for a newer version.
 *
 * Calls `report(true)` when a newer version starts installing on a device that
 * already runs one, and `report(false)` if the reload does not come: the
 * install failed, or the browser does not reload. A first install reports
 * nothing; there is no older version, so nothing reloads.
 */
export function watchForUpdate(
  registration: WatchableRegistration,
  report: (updating: boolean) => void,
  reloadGraceMs: number = RELOAD_GRACE_MS,
): void {
  let watched: InstallingWorker | null = null

  function follow(worker: InstallingWorker | null) {
    // Same rule as public/sw-update.js: only a worker that replaces an active one reloads.
    if (!worker || worker === watched || registration.active == null) return
    watched = worker
    report(true)
    worker.addEventListener('statechange', () => {
      // A worker that a still newer one has replaced no longer decides anything.
      if (worker !== watched) return
      if (worker.state === 'redundant') report(false)
      if (worker.state === 'activated') {
        setTimeout(() => {
          if (worker === watched) report(false)
        }, reloadGraceMs)
      }
    })
  }

  follow(registration.installing ?? registration.waiting)
  registration.addEventListener('updatefound', () => follow(registration.installing))
}
