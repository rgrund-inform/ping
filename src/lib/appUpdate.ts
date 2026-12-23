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
