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

/**
 * A message as it should land in a chat: the text, then the link on its own
 * line. Without a link it is the text alone. Copy and Share both send this.
 */
export function messageWithLink(text: string, link?: string): string {
  return link ? `${text}\n${link}` : text
}

/**
 * What `navigator.share()` gets for a title, a text and an optional link.
 *
 * The link travels inside `text`, and `url` is left out on purpose. A browser
 * may drop or merge the members it is given: Firefox for Android hands only
 * `url` and `title` to the system share sheet and loses the text. One string
 * in `text` arrives whole — and passing the link as `url` as well would make
 * browsers that append it (Chrome for Android) send it twice.
 *
 * `title` becomes a mail subject at best; messengers mostly ignore it.
 */
export function shareSheetData(title: string, text: string, link?: string): ShareData {
  return { title, text: messageWithLink(text, link) }
}
