/**
 * Read-only links into the app: `#/wrapped/<year>?s=<spaceId>&r=<readKey>`.
 * They carry a read key (see readKey.ts), never the space token, so whoever
 * gets one can look but not edit. Client only — the Worker never builds links.
 */
import { SPACE_ID_PATTERN } from './protocol'
import { READ_KEY_PATTERN } from './readKey'

export interface SharedView {
  spaceId: string
  readKey: string
}

/** Validates the `s` / `r` query values of a read-only link. */
export function validSharedView(spaceId: unknown, readKey: unknown): SharedView | null {
  if (typeof spaceId !== 'string' || typeof readKey !== 'string') return null
  if (!SPACE_ID_PATTERN.test(spaceId) || !READ_KEY_PATTERN.test(readKey)) return null
  return { spaceId, readKey }
}

/**
 * Read-only link to a year's Wrapped story:
 * `#/wrapped/<year>?s=<spaceId>&r=<readKey>&y=<year>`.
 * `base` is origin + pathname of the app, e.g. `https://example.github.io/ping/`.
 *
 * `y` repeats the year of the path. A cached version from before Wrapped does
 * not know the route: it falls back to Home and keeps only the query. Once the
 * update has reloaded the page, the router finds the way from there
 * (`linkYear`, router/index.ts).
 */
export function buildWrappedUrl(
  view: SharedView,
  year: number,
  base: string = `${location.origin}${location.pathname}`,
): string {
  const query = new URLSearchParams({ s: view.spaceId, r: view.readKey, y: String(year) })
  return `${base}#/wrapped/${year}?${query.toString()}`
}

/** The year a read-only link names in its query (`y`); null when missing or not a year. */
export function linkYear(value: unknown): number | null {
  return typeof value === 'string' && /^[1-9]\d{3}$/.test(value) ? Number(value) : null
}
