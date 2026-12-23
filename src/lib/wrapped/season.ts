/**
 * When a year's Wrapped is offered. A story opens on 1 December of its year
 * and stays available afterwards; the Home banner advertises it until the end
 * of January.
 */
import type { Tournament } from '../../types'

/** Below this many matches a year has no story worth telling. */
export const MIN_MATCHES_FOR_WRAPPED = 20

const DECEMBER = 11
const JANUARY = 0

/** Played, non-bye matches per calendar year (local time). */
function matchesPerYear(tournaments: Tournament[]): Map<number, number> {
  const counts = new Map<number, number>()
  for (const t of tournaments) {
    for (const m of t.matches) {
      if (m.bye || m.winnerSide === null || m.a === null || m.b === null) continue
      const year = new Date(m.playedAt ?? t.startedAt ?? t.createdAt).getFullYear()
      counts.set(year, (counts.get(year) ?? 0) + 1)
    }
  }
  return counts
}

/** The year `#/wrapped` shows without an explicit year: this one in December, else the last. */
export function defaultWrappedYear(now: number = Date.now()): number {
  const d = new Date(now)
  return d.getMonth() === DECEMBER ? d.getFullYear() : d.getFullYear() - 1
}

/** Years whose story is open and has enough matches, newest first. */
export function wrappedYears(tournaments: Tournament[], now: number = Date.now()): number[] {
  const latestOpen = defaultWrappedYear(now)
  const years: number[] = []
  for (const [year, matches] of matchesPerYear(tournaments)) {
    if (year <= latestOpen && matches >= MIN_MATCHES_FOR_WRAPPED) years.push(year)
  }
  return years.sort((a, b) => b - a)
}

/** The year to advertise on Home right now (December and January only), or null. */
export function bannerYear(tournaments: Tournament[], now: number = Date.now()): number | null {
  const month = new Date(now).getMonth()
  if (month !== DECEMBER && month !== JANUARY) return null
  const year = defaultWrappedYear(now)
  return wrappedYears(tournaments, now).includes(year) ? year : null
}
