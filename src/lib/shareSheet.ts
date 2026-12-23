/**
 * Telling "the user closed the share sheet" from "no share sheet ever opened".
 *
 * `navigator.share()` rejects with `AbortError` in both cases: by the spec
 * when the user cancels, and in Firefox for Android also when its share
 * prompt fails. Nobody closes a sheet within a moment of asking for it, so an
 * abort that comes back that fast means the sheet never opened.
 */
export const QUICK_ABORT_MS = 700

/** `dismissed`: the user's choice, nothing to report. `failed`: tell them, offer Copy. */
export type ShareFailure = 'dismissed' | 'failed'

export function classifyShareError(err: unknown, elapsedMs: number): ShareFailure {
  const aborted =
    typeof err === 'object' && err !== null && (err as { name?: unknown }).name === 'AbortError'
  return aborted && elapsedMs >= QUICK_ABORT_MS ? 'dismissed' : 'failed'
}
