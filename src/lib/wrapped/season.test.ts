import { describe, expect, test } from 'bun:test'
import type { Tournament } from '../../types'
import { MIN_MATCHES_FOR_WRAPPED, bannerYear, defaultWrappedYear, wrappedYears } from './season'

const at = (year: number, month: number, day: number) => new Date(year, month, day, 13).getTime()

/** A finished round-robin with `n` matches between x and y, all played at `playedAt`. */
function tournament(id: string, n: number, playedAt: number): Tournament {
  return {
    id,
    name: id,
    mode: 'round-robin',
    scoring: 'points',
    maxScore: 7,
    status: 'completed',
    createdAt: playedAt,
    updatedAt: playedAt,
    startedAt: playedAt,
    players: ['x', 'y'],
    matches: Array.from({ length: n }, (_, i) => ({
      id: `${id}-${i}`,
      round: 1,
      a: 'x',
      b: 'y',
      winnerSide: 'a' as const,
      loserScore: 3,
      playedAt,
    })),
    bracketLocked: false,
  }
}

describe('defaultWrappedYear', () => {
  test('is the current year in December and the previous year otherwise', () => {
    expect(defaultWrappedYear(at(2026, 11, 1))).toBe(2026)
    expect(defaultWrappedYear(at(2026, 11, 31))).toBe(2026)
    expect(defaultWrappedYear(at(2027, 0, 1))).toBe(2026)
    expect(defaultWrappedYear(at(2026, 10, 30))).toBe(2025)
  })
})

describe('wrappedYears', () => {
  const enough = tournament('a', MIN_MATCHES_FOR_WRAPPED, at(2025, 5, 1))
  const thin = tournament('b', MIN_MATCHES_FOR_WRAPPED - 1, at(2024, 5, 1))
  const current = tournament('c', MIN_MATCHES_FOR_WRAPPED, at(2026, 5, 1))

  test('lists open years with enough matches, newest first', () => {
    expect(wrappedYears([enough, thin, current], at(2026, 11, 5))).toEqual([2026, 2025])
  })

  test('a year opens on 1 December', () => {
    expect(wrappedYears([enough, current], at(2026, 10, 30))).toEqual([2025])
  })

  test('ignores unplayed matches and byes', () => {
    const t = tournament('d', MIN_MATCHES_FOR_WRAPPED, at(2025, 5, 1))
    t.matches[0].winnerSide = null
    expect(wrappedYears([t], at(2026, 5, 1))).toEqual([])
    t.matches[0].winnerSide = 'a'
    t.matches[1].bye = true
    expect(wrappedYears([t], at(2026, 5, 1))).toEqual([])
  })
})

describe('bannerYear', () => {
  const season = tournament('a', MIN_MATCHES_FOR_WRAPPED, at(2026, 5, 1))

  test('advertises the year in December and January', () => {
    expect(bannerYear([season], at(2026, 11, 23))).toBe(2026)
    expect(bannerYear([season], at(2027, 0, 31))).toBe(2026)
  })

  test('is silent outside the season and without enough matches', () => {
    expect(bannerYear([season], at(2026, 10, 30))).toBeNull()
    expect(bannerYear([season], at(2027, 1, 1))).toBeNull()
    expect(bannerYear([tournament('b', 3, at(2026, 5, 1))], at(2026, 11, 23))).toBeNull()
  })
})
