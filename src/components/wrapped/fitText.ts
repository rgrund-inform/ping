/**
 * Font sizes for the oversized type in the story, chosen from the text itself
 * so a long word or phrase never overflows the slide. This is an estimate, not
 * a measurement: it needs no DOM and no resize handling, and it errs on the
 * wide side. The slide's `overflow-wrap` is the safety net for odd glyphs.
 */

const NARROW = "iljtfrI.,:;!'|()[]-–"
const WIDE = 'mwMW@%'

/** Rough advance width of `text` in em for a heavy sans-serif. */
export function estimateEm(text: string): number {
  let em = 0
  for (const ch of text) {
    if (ch === ' ') em += 0.28
    else if (WIDE.includes(ch)) em += 0.95
    else if (NARROW.includes(ch)) em += 0.4
    else if (ch >= '0' && ch <= '9') em += 0.66
    else if (ch !== ch.toLowerCase()) em += 0.74
    else em += 0.62
  }
  return em
}

export interface FitOptions {
  /** Available line width in `cqw` (percent of the slide's width). */
  width: number
  /** Lines the text may wrap to. Default 1. */
  maxLines?: number
  /** Lower and upper bound in rem. */
  min: number
  max: number
}

/** A CSS `font-size` at which `text` fits `width` on at most `maxLines` lines. */
export function fitFontSize(text: string, opts: FitOptions): string {
  const { width, maxLines = 1, min, max } = opts
  // A line can break at a space and after a hyphen.
  const words = text.trim().split(/\s+|(?<=-)/)
  const longestWord = Math.max(...words.map(estimateEm))
  // Wrapping never fills every line, hence the 20 % slack.
  const perLine = maxLines > 1 ? (estimateEm(text) / maxLines) * 1.2 : estimateEm(text)
  const cqw = width / Math.max(longestWord, perLine, 1)
  return `clamp(${min}rem, ${cqw.toFixed(2)}cqw, ${max}rem)`
}
