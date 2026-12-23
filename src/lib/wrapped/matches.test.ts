import { describe, expect, test } from 'bun:test'
import type { Match, Player, PlayerId, Tournament } from '../../types'
import {
  estimateDurations,
  halfRates,
  isDecider,
  isShutout,
  longestWinStreak,
  wrappedMatches,
  yearRange,
  yearStats,
} from './matches'
import type { WrappedInput, WrappedMatch } from './types'

const YEAR = 2026

/** A local time in 2026. */
function at(month: number, day: number, hour = 12, minute = 0, second = 0): number {
  return new Date(YEAR, month, day, hour, minute, second).getTime()
}

interface Result {
  w: PlayerId
  l: PlayerId
  /** Loser score, default 5; null = win-only. */
  score?: number | null
  /** Omitted = no `playedAt`. */
  at?: number
  round?: number
}

interface TournamentSpec {
  id: string
  players: PlayerId[]
  results: Result[]
  mode?: 'round-robin' | 'knockout'
  status?: 'running' | 'completed'
  maxScore?: number
  createdAt?: number
  startedAt?: number
  completedAt?: number
  extraMatches?: Match[]
}

function tournament(opts: TournamentSpec): Tournament {
  const matches: Match[] = opts.results.map((r, i) => {
    // Alternate the winner's side so both are exercised.
    const winnerIsA = i % 2 === 0
    return {
      id: `${opts.id}-${i}`,
      round: r.round ?? 1,
      a: winnerIsA ? r.w : r.l,
      b: winnerIsA ? r.l : r.w,
      winnerSide: winnerIsA ? 'a' : 'b',
      loserScore: r.score === undefined ? 5 : r.score,
      playedAt: r.at,
    }
  })
  return {
    id: opts.id,
    name: `Cup ${opts.id}`,
    mode: opts.mode ?? 'round-robin',
    maxScore: opts.maxScore ?? 11,
    status: opts.status ?? 'completed',
    createdAt: opts.createdAt ?? 0,
    updatedAt: 0,
    startedAt: opts.startedAt,
    completedAt: opts.completedAt,
    players: opts.players,
    matches: [...matches, ...(opts.extraMatches ?? [])],
    bracketLocked: false,
  }
}

/** `count` wins of `w` over `l`, two minutes apart, the first one at `start`. */
function wins(w: PlayerId, l: PlayerId, count: number, start: number, score = 5): Result[] {
  const out: Result[] = []
  for (let i = 0; i < count; i++) out.push({ w, l, score, at: start + i * 120_000 })
  return out
}

function roster(...ids: PlayerId[]): Record<PlayerId, Player> {
  const players: Record<PlayerId, Player> = {}
  for (const id of ids) players[id] = { id, name: id.toUpperCase(), createdAt: 0, updatedAt: 0 }
  return players
}

function input(tournaments: Tournament[], ...ids: PlayerId[]): WrappedInput {
  return { players: roster(...ids), tournaments, year: YEAR }
}

/** An auto-advanced knockout placeholder; never a real match. */
const bye: Match = { id: 'bye', round: 1, a: 'x', b: null, winnerSide: 'a', loserScore: null, bye: true }

function wrappedMatch(overrides: Partial<WrappedMatch>): WrappedMatch {
  return {
    id: 'm',
    tournamentId: 't',
    tournamentName: 'T',
    winner: 'x',
    loser: 'y',
    loserScore: 5,
    maxScore: 11,
    playedAt: 0,
    seconds: 120,
    ...overrides,
  }
}

describe('yearRange', () => {
  test('spans the local calendar year, end exclusive', () => {
    expect(yearRange(2026)).toEqual({
      from: new Date(2026, 0, 1, 0, 0, 0, 0).getTime(),
      to: new Date(2027, 0, 1, 0, 0, 0, 0).getTime(),
    })
  })
})

describe('estimateDurations', () => {
  test('a match lasts as long as the gap to the previous result', () => {
    const t = tournament({
      id: 't',
      players: ['x', 'y'],
      startedAt: at(0, 10, 12, 0),
      results: [
        // Out of order on purpose: results are sorted by time.
        { w: 'x', l: 'y', at: at(0, 10, 12, 5) },
        { w: 'x', l: 'y', at: at(0, 10, 12, 2) },
      ],
    })
    const d = estimateDurations([t])
    expect(d.get('t-1')).toBe(120) // 12:00 start → 12:02
    expect(d.get('t-0')).toBe(180) // 12:02 → 12:05
  })

  test('bulk entry, pauses and missing timestamps get the median of the trusted gaps', () => {
    const t = tournament({
      id: 't',
      players: ['x', 'y'],
      startedAt: at(0, 10, 12, 0),
      results: [
        { w: 'x', l: 'y', at: at(0, 10, 12, 2) }, // 120 s
        { w: 'x', l: 'y', at: at(0, 10, 12, 5) }, // 180 s
        { w: 'x', l: 'y', at: at(0, 10, 12, 5, 5) }, // 5 s: bulk entry
        { w: 'x', l: 'y', at: at(0, 10, 13, 0) }, // 55 min: a break
        { w: 'x', l: 'y' }, // no timestamp
      ],
    })
    const d = estimateDurations([t])
    expect(d.get('t-0')).toBe(120)
    expect(d.get('t-1')).toBe(180)
    // Median of 120 and 180.
    expect(d.get('t-2')).toBe(150)
    expect(d.get('t-3')).toBe(150)
    expect(d.get('t-4')).toBe(150)
  })

  test('trusts gaps of exactly 20 s and 600 s, but not 19 s or 601 s', () => {
    const start = at(0, 10, 12, 0)
    const t = tournament({
      id: 't',
      players: ['x', 'y'],
      startedAt: start,
      results: [
        { w: 'x', l: 'y', at: start + 20_000 }, // 20 s
        { w: 'x', l: 'y', at: start + 620_000 }, // 600 s
        { w: 'x', l: 'y', at: start + 639_000 }, // 19 s
        { w: 'x', l: 'y', at: start + 1_240_000 }, // 601 s
      ],
    })
    const d = estimateDurations([t])
    expect(d.get('t-0')).toBe(20)
    expect(d.get('t-1')).toBe(600)
    // Median of 20 and 600.
    expect(d.get('t-2')).toBe(310)
    expect(d.get('t-3')).toBe(310)
  })

  test('the median is taken across all tournaments', () => {
    const timed = tournament({
      id: 'timed',
      players: ['x', 'y'],
      startedAt: at(0, 10, 12, 0),
      results: [{ w: 'x', l: 'y', at: at(0, 10, 12, 1) }],
    })
    const untimed = tournament({ id: 'untimed', players: ['x', 'y'], results: [{ w: 'x', l: 'y' }] })
    expect(estimateDurations([timed, untimed]).get('untimed-0')).toBe(60)
  })

  test('falls back to 120 s when no gap can be trusted', () => {
    const t = tournament({ id: 't', players: ['x', 'y'], results: [{ w: 'x', l: 'y' }] })
    expect(estimateDurations([t]).get('t-0')).toBe(120)
  })

  test('measures the first match from createdAt when the tournament has no startedAt', () => {
    const t = tournament({
      id: 't',
      players: ['x', 'y'],
      createdAt: at(0, 10, 12, 0),
      results: [{ w: 'x', l: 'y', at: at(0, 10, 12, 4) }],
    })
    expect(estimateDurations([t]).get('t-0')).toBe(240)
  })

  test('ignores byes and unplayed matches', () => {
    const t = tournament({
      id: 't',
      players: ['x', 'y'],
      startedAt: at(0, 10, 12, 0),
      results: [{ w: 'x', l: 'y', at: at(0, 10, 12, 10) }],
      extraMatches: [
        // A bye stamped in between must not shorten the real match.
        { ...bye, playedAt: at(0, 10, 12, 9) },
        { id: 'open', round: 1, a: 'x', b: 'y', winnerSide: null, loserScore: null },
      ],
    })
    const d = estimateDurations([t])
    expect(d.get('t-0')).toBe(600)
    expect(d.has('bye')).toBe(false)
    expect(d.has('open')).toBe(false)
  })
})

describe('wrappedMatches', () => {
  test('maps winner, loser, score and tournament of a played match', () => {
    const t = tournament({
      id: 't',
      players: ['x', 'y'],
      maxScore: 7,
      startedAt: at(2, 1, 18, 0),
      results: [
        { w: 'x', l: 'y', score: 3, at: at(2, 1, 18, 2) },
        { w: 'y', l: 'x', score: null, at: at(2, 1, 18, 5) },
      ],
    })
    expect(wrappedMatches(input([t], 'x', 'y'))).toEqual([
      {
        id: 't-0',
        tournamentId: 't',
        tournamentName: 'Cup t',
        winner: 'x',
        loser: 'y',
        loserScore: 3,
        maxScore: 7,
        playedAt: at(2, 1, 18, 2),
        seconds: 120,
      },
      {
        id: 't-1',
        tournamentId: 't',
        tournamentName: 'Cup t',
        winner: 'y',
        loser: 'x',
        loserScore: null,
        maxScore: 7,
        playedAt: at(2, 1, 18, 5),
        seconds: 180,
      },
    ])
  })

  test('keeps only matches of the year, the end of the year being exclusive', () => {
    const t = tournament({
      id: 't',
      players: ['x', 'y'],
      results: [
        { w: 'x', l: 'y', at: new Date(2025, 11, 31, 23, 59).getTime() },
        { w: 'x', l: 'y', at: new Date(2026, 0, 1, 0, 0).getTime() },
        { w: 'x', l: 'y', at: new Date(2026, 11, 31, 23, 59).getTime() },
        { w: 'x', l: 'y', at: new Date(2027, 0, 1, 0, 0).getTime() },
      ],
    })
    expect(wrappedMatches(input([t], 'x', 'y')).map((m) => m.id)).toEqual(['t-1', 't-2'])
  })

  test('sorts by playedAt across tournaments', () => {
    const late = tournament({ id: 'late', players: ['x', 'y'], results: wins('x', 'y', 1, at(5, 1)) })
    const early = tournament({ id: 'early', players: ['x', 'y'], results: wins('x', 'y', 1, at(1, 1)) })
    expect(wrappedMatches(input([late, early], 'x', 'y')).map((m) => m.id)).toEqual([
      'early-0',
      'late-0',
    ])
  })

  test('a match without playedAt takes the start, else the creation of its tournament', () => {
    const started = tournament({
      id: 'started',
      players: ['x', 'y'],
      createdAt: new Date(2025, 5, 1).getTime(),
      startedAt: at(3, 1),
      results: [{ w: 'x', l: 'y' }],
    })
    const created = tournament({
      id: 'created',
      players: ['x', 'y'],
      createdAt: at(4, 1),
      results: [{ w: 'x', l: 'y' }],
    })
    const lastYear = tournament({
      id: 'lastYear',
      players: ['x', 'y'],
      createdAt: new Date(2025, 5, 1).getTime(),
      results: [{ w: 'x', l: 'y' }],
    })
    const matches = wrappedMatches(input([started, created, lastYear], 'x', 'y'))
    expect(matches.map((m) => [m.id, m.playedAt])).toEqual([
      ['started-0', at(3, 1)],
      ['created-0', at(4, 1)],
    ])
  })

  test('skips byes, unplayed matches and matches with an open slot', () => {
    const t = tournament({
      id: 't',
      players: ['x', 'y'],
      results: wins('x', 'y', 1, at(1, 1)),
      extraMatches: [
        { ...bye, playedAt: at(1, 1) },
        { id: 'open', round: 1, a: 'x', b: 'y', winnerSide: null, loserScore: null },
        { id: 'half', round: 2, a: 'x', b: null, winnerSide: 'a', loserScore: 3, playedAt: at(1, 1) },
      ],
    })
    expect(wrappedMatches(input([t], 'x', 'y')).map((m) => m.id)).toEqual(['t-0'])
  })

  test('estimates durations before filtering by year', () => {
    const t = tournament({
      id: 'newYear',
      players: ['x', 'y'],
      startedAt: new Date(2025, 11, 31, 23, 50).getTime(),
      results: [
        { w: 'x', l: 'y', at: new Date(2025, 11, 31, 23, 59).getTime() },
        { w: 'x', l: 'y', at: new Date(2026, 0, 1, 0, 1).getTime() },
      ],
    })
    const matches = wrappedMatches(input([t], 'x', 'y'))
    expect(matches).toHaveLength(1)
    // Two minutes since last year's result, not eleven since the start.
    expect(matches[0].seconds).toBe(120)
  })

  test('other years do not change the estimate (a read-only link only has this year)', () => {
    // No trusted gap in 2026, so the one untimed match gets the fallback …
    const thisYear = tournament({
      id: 'now',
      players: ['x', 'y'],
      startedAt: at(3, 1),
      results: [{ w: 'x', l: 'y' }],
    })
    // … and must not borrow the 60 s median of a tournament from last year.
    const lastYear = tournament({
      id: 'old',
      players: ['x', 'y'],
      startedAt: new Date(2025, 3, 1, 12, 0).getTime(),
      results: [{ w: 'x', l: 'y', at: new Date(2025, 3, 1, 12, 1).getTime() }],
    })
    const alone = wrappedMatches(input([thisYear], 'x', 'y'))
    const withHistory = wrappedMatches(input([lastYear, thisYear], 'x', 'y'))
    expect(withHistory).toEqual(alone)
    expect(alone[0].seconds).toBe(120)
  })
})

describe('isDecider / isShutout', () => {
  test('a decider ends one point short of maxScore', () => {
    expect(isDecider(wrappedMatch({ maxScore: 7, loserScore: 6 }))).toBe(true)
    expect(isDecider(wrappedMatch({ maxScore: 7, loserScore: 5 }))).toBe(false)
    expect(isDecider(wrappedMatch({ maxScore: 11, loserScore: 6 }))).toBe(false)
  })

  test('a shutout ends to nil', () => {
    expect(isShutout(wrappedMatch({ loserScore: 0 }))).toBe(true)
    expect(isShutout(wrappedMatch({ loserScore: 1 }))).toBe(false)
  })

  test('a win-only result is neither', () => {
    expect(isDecider(wrappedMatch({ loserScore: null }))).toBe(false)
    expect(isShutout(wrappedMatch({ loserScore: null }))).toBe(false)
  })
})

describe('longestWinStreak', () => {
  /** A chronological list for player x: 'W' = win, 'L' = loss, one minute apart. */
  function form(results: string): WrappedMatch[] {
    return [...results].map((r, i) =>
      wrappedMatch({
        id: `m${i}`,
        winner: r === 'W' ? 'x' : 'y',
        loser: r === 'W' ? 'y' : 'x',
        playedAt: i * 60_000,
      }),
    )
  }

  test('finds the longest run of wins with its first and last match', () => {
    expect(longestWinStreak(form('WWLWWWL'), 'x')).toEqual({ n: 3, from: 180_000, to: 300_000 })
  })

  test('keeps the earlier of two equally long runs', () => {
    expect(longestWinStreak(form('WWLWW'), 'x')).toEqual({ n: 2, from: 0, to: 60_000 })
  })

  test('is null without a win', () => {
    expect(longestWinStreak(form('LLL'), 'x')).toBeNull()
    expect(longestWinStreak([], 'x')).toBeNull()
  })
})

describe('halfRates', () => {
  test('splits an odd number of matches into floor(n/2) and the rest', () => {
    const matches = ['x', 'y', 'x', 'x', 'y'].map((winner, i) =>
      wrappedMatch({ id: `m${i}`, winner, loser: winner === 'x' ? 'y' : 'x', playedAt: i }),
    )
    // First two: 1 of 2. Last three: 2 of 3.
    const halves = halfRates(matches, 'x')
    expect(halves.before).toBe(0.5)
    expect(halves.after).toBeCloseTo(2 / 3)
  })
})

describe('yearStats', () => {
  test('tallies every player and orders them by matches, then name', () => {
    const t = tournament({
      id: 't',
      players: ['x', 'y', 'z', 'q'],
      maxScore: 7,
      results: [
        { w: 'x', l: 'y', score: 6, at: at(1, 1, 12, 0) },
        { w: 'y', l: 'x', score: 6, at: at(1, 1, 12, 5) },
        { w: 'x', l: 'y', score: null, at: at(1, 2, 12, 0) },
        { w: 'x', l: 'z', score: 0, at: at(1, 3, 12, 0) },
        { w: 'q', l: 'z', score: 2, at: at(1, 3, 12, 5) },
      ],
    })
    const stats = yearStats(input([t], 'x', 'y', 'z', 'q'))
    expect(stats.year).toBe(YEAR)
    expect(stats.matches).toHaveLength(5)
    expect(stats.matchDays).toBe(3)
    // x 4, y 3, z 2, q 1.
    expect(stats.players.map((p) => p.playerId)).toEqual(['x', 'y', 'z', 'q'])

    const x = stats.byId.get('x')!
    expect(x.name).toBe('X')
    expect(x.matches.map((m) => m.id)).toEqual(['t-0', 't-1', 't-2', 't-3'])
    expect(x.wins).toBe(3)
    expect(x.losses).toBe(1)
    expect(x.winRate).toBe(0.75)
    expect(x.matchDays).toBe(3)
    expect(x.scoredMatches).toBe(3)
    expect(x.deciders).toEqual({ wins: 1, losses: 1 })
    expect(x.longestStreak).toEqual({ n: 2, from: at(1, 2, 12, 0), to: at(1, 3, 12, 0) })
    expect(x.halves).toEqual({ before: 0.5, after: 1 })
  })

  test('players with the same number of matches are ordered by name', () => {
    const t = tournament({ id: 't', players: ['b', 'a'], results: wins('b', 'a', 2, at(1, 1)) })
    expect(yearStats(input([t], 'a', 'b')).players.map((p) => p.playerId)).toEqual(['a', 'b'])
  })

  test('a player missing from the store is called "?"', () => {
    const t = tournament({ id: 't', players: ['x', 'gone'], results: wins('x', 'gone', 1, at(1, 1)) })
    expect(yearStats(input([t], 'x')).byId.get('gone')!.name).toBe('?')
  })

  describe('titles', () => {
    /** a beats everyone, b beats c and d, c beats d. */
    function league(id: string, start: number, extra: Partial<TournamentSpec> = {}) {
      return tournament({
        id,
        players: ['a', 'b', 'c', 'd'],
        completedAt: start + 3_600_000,
        results: [
          ...wins('a', 'b', 1, start),
          ...wins('a', 'c', 1, start + 120_000),
          ...wins('a', 'd', 1, start + 240_000),
          ...wins('b', 'c', 1, start + 360_000),
          ...wins('b', 'd', 1, start + 480_000),
          ...wins('c', 'd', 1, start + 600_000),
        ],
        ...extra,
      })
    }

    test('a round-robin gives a title to the winner and a podium to the top half', () => {
      const stats = yearStats(input([league('t', at(4, 1))], 'a', 'b', 'c', 'd'))
      expect(stats.titles.get('a')).toEqual({ won: 1, podiums: 1, entered: 1 })
      expect(stats.titles.get('b')).toEqual({ won: 0, podiums: 1, entered: 1 })
      // Third of four is not a podium: the podium never exceeds the top half.
      expect(stats.titles.get('c')).toEqual({ won: 0, podiums: 0, entered: 1 })
      expect(stats.titles.get('d')).toEqual({ won: 0, podiums: 0, entered: 1 })
      expect(stats.byId.get('a')!.titles).toEqual({ won: 1, podiums: 1, entered: 1 })
    })

    test('a tournament with two players is not a title', () => {
      const duel = tournament({
        id: 'duel',
        players: ['a', 'b'],
        completedAt: at(4, 1, 13),
        results: wins('a', 'b', 1, at(4, 1)),
      })
      const stats = yearStats(input([duel], 'a', 'b'))
      expect(stats.titles.size).toBe(0)
      expect(stats.byId.get('a')!.titles).toEqual({ won: 0, podiums: 0, entered: 0 })
    })

    test('three players are enough', () => {
      const trio = tournament({
        id: 'trio',
        players: ['a', 'b', 'c'],
        completedAt: at(4, 1, 13),
        results: [
          ...wins('a', 'b', 1, at(4, 1, 12, 0)),
          ...wins('a', 'c', 1, at(4, 1, 12, 2)),
          ...wins('b', 'c', 1, at(4, 1, 12, 4)),
        ],
      })
      expect(yearStats(input([trio], 'a', 'b', 'c')).titles.get('a')!.won).toBe(1)
    })

    test('a running tournament is not a title', () => {
      const running = league('t', at(4, 1), { status: 'running', completedAt: undefined })
      expect(yearStats(input([running], 'a', 'b', 'c', 'd')).titles.size).toBe(0)
    })

    test('a title belongs to the year the tournament was completed in', () => {
      // Played on New Year's Eve 2025, completed after midnight.
      const start = new Date(2025, 11, 31, 23, 0).getTime()
      const overMidnight = league('t', start, { completedAt: at(0, 1, 0, 30) })
      const stats = yearStats(input([overMidnight], 'a', 'b', 'c', 'd'))
      expect(stats.matches).toHaveLength(0)
      expect(stats.titles.get('a')).toEqual({ won: 1, podiums: 1, entered: 1 })

      const lastYear = league('t', start, { completedAt: start + 3_600_000 - 1 })
      expect(yearStats(input([lastYear], 'a', 'b', 'c', 'd')).titles.size).toBe(0)
    })

    test('without completedAt the last result decides the year', () => {
      const thisYear = league('t', at(4, 1), { completedAt: undefined })
      expect(yearStats(input([thisYear], 'a', 'b', 'c', 'd')).titles.get('a')!.won).toBe(1)

      const lastYear = league('t', new Date(2025, 4, 1).getTime(), { completedAt: undefined })
      expect(yearStats(input([lastYear], 'a', 'b', 'c', 'd')).titles.size).toBe(0)
    })

    test('in a knockout only the champion is on the podium', () => {
      const cup = tournament({
        id: 'cup',
        mode: 'knockout',
        players: ['a', 'b', 'c', 'd'],
        completedAt: at(4, 1, 13),
        results: [
          { w: 'a', l: 'd', at: at(4, 1, 12, 0), round: 1 },
          { w: 'b', l: 'c', at: at(4, 1, 12, 2), round: 1 },
          { w: 'b', l: 'a', at: at(4, 1, 12, 4), round: 2 },
        ],
      })
      const stats = yearStats(input([cup], 'a', 'b', 'c', 'd'))
      expect(stats.titles.get('b')).toEqual({ won: 1, podiums: 1, entered: 1 })
      expect(stats.titles.get('a')).toEqual({ won: 0, podiums: 0, entered: 1 })
    })
  })

  describe('upsets', () => {
    /** s and w play each other only: s wins `sWins`, then w wins `wWins`. */
    function duel(sWins: number, wWins: number): WrappedInput {
      const t = tournament({
        id: 't',
        players: ['s', 'w'],
        results: [...wins('s', 'w', sWins, at(1, 1)), ...wins('w', 's', wWins, at(1, 2))],
      })
      return input([t], 's', 'w')
    }

    test('a win over a player with a clearly better win rate is an upset', () => {
      const stats = yearStats(duel(16, 4))
      // Each of the four wins of w (20 %) over s (80 %).
      expect(stats.upsets).toHaveLength(4)
      expect(stats.upsets[0].winnerRate).toBe(0.2)
      expect(stats.upsets[0].loserRate).toBe(0.8)
      // Same gap everywhere, so the latest match comes first.
      expect(stats.upsets[0].match).toEqual({
        winnerId: 'w',
        winnerName: 'W',
        loserId: 's',
        loserName: 'S',
        maxScore: 11,
        loserScore: 5,
        playedAt: at(1, 2, 12, 6),
        tournamentName: 'Cup t',
      })
      expect(stats.byId.get('w')!.upsetWins).toHaveLength(4)
      expect(stats.byId.get('s')!.upsetWins).toHaveLength(0)
    })

    test('a gap of exactly 20 points counts, a smaller one does not', () => {
      // 60 % vs 40 %; 0.6 − 0.4 is just below 0.2 in floating point.
      expect(yearStats(duel(12, 8)).upsets).toHaveLength(8)
      // 55 % vs 45 %.
      expect(yearStats(duel(11, 9)).upsets).toHaveLength(0)
    })

    test('both players need 20 matches', () => {
      expect(yearStats(duel(15, 4)).upsets).toHaveLength(0)

      // 19 matches between s and w; a third player lifts only one of them to 20 or more.
      const nineteen = [...wins('s', 'w', 15, at(1, 1)), ...wins('w', 's', 4, at(1, 2))]
      const onlyLoserRegular = tournament({
        id: 't',
        players: ['s', 'w', 'f'],
        results: [...nineteen, ...wins('s', 'f', 5, at(1, 3))],
      })
      expect(yearStats(input([onlyLoserRegular], 's', 'w', 'f')).upsets).toHaveLength(0)
      const onlyWinnerRegular = tournament({
        id: 't',
        players: ['s', 'w', 'f'],
        results: [...nineteen, ...wins('f', 'w', 5, at(1, 3))],
      })
      expect(yearStats(input([onlyWinnerRegular], 's', 'w', 'f')).upsets).toHaveLength(0)
    })

    test('the biggest gap comes first', () => {
      // s 29-1 vs m and 16-4 vs w; m 20-0 vs w.
      const t = tournament({
        id: 't',
        players: ['s', 'm', 'w'],
        results: [
          ...wins('s', 'm', 29, at(1, 1)),
          ...wins('m', 's', 1, at(1, 2)),
          ...wins('s', 'w', 16, at(1, 3)),
          ...wins('w', 's', 4, at(1, 4)),
          ...wins('m', 'w', 20, at(1, 5)),
        ],
      })
      const stats = yearStats(input([t], 's', 'm', 'w'))
      // s 45/50 = 90 %, m 21/50 = 42 %, w 4/40 = 10 %: four wins of w over s, one of m over s.
      expect(stats.upsets).toHaveLength(5)
      expect(stats.upsets[0].match.winnerId).toBe('w')
      expect(stats.upsets[0].loserRate - stats.upsets[0].winnerRate).toBeCloseTo(0.8)
      expect(stats.upsets[4].match.winnerId).toBe('m')
    })
  })
})
