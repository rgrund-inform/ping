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
 * Read-only link to a year's Wrapped story: `#/wrapped/<year>?s=<spaceId>&r=<readKey>`.
 * `base` is origin + pathname of the app, e.g. `https://example.github.io/ping/`.
 */
export function buildWrappedUrl(
  view: SharedView,
  year: number,
  base: string = `${location.origin}${location.pathname}`,
): string {
  const query = new URLSearchParams({ s: view.spaceId, r: view.readKey })
  return `${base}#/wrapped/${year}?${query.toString()}`
}
