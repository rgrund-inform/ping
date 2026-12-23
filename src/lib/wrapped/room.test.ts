import { describe, expect, test } from 'bun:test'
import type { Match, Player, PlayerId, Tournament } from '../../types'
import { roomWrapped } from './room'
import type { WrappedInput } from './types'

const YEAR = 2026

/** A local time in 2026. */
function at(month: number, day: number, hour = 12, minute = 0): number {
  return new Date(YEAR, month, day, hour, minute).getTime()
}

interface Result {
  w: PlayerId
  l: PlayerId
  /** Loser score, default 5; null = win-only. */
  score?: number | null
  at: number
  round?: number
}

function tournament(opts: {
  id: string
  players: PlayerId[]
  results: Result[]
  mode?: 'round-robin' | 'knockout'
  status?: 'running' | 'completed'
  maxScore?: number
  startedAt?: number
  completedAt?: number
}): Tournament {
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
    createdAt: 0,
    updatedAt: 0,
    startedAt: opts.startedAt,
    completedAt: opts.completedAt,
    players: opts.players,
    matches,
    bracketLocked: false,
  }
}

/** `count` wins of `w` over `l`, two minutes apart, the first one at `start`. */
function wins(w: PlayerId, l: PlayerId, count: number, start: number, score = 5): Result[] {
  const out: Result[] = []
  for (let i = 0; i < count; i++) out.push({ w, l, score, at: start + i * 120_000 })
  return out
}

/** Players are named after their id in upper case. */
function input(tournaments: Tournament[]): WrappedInput {
  const players: Record<PlayerId, Player> = {}
  for (const t of tournaments) {
    for (const id of t.players) {
      players[id] = { id, name: id.toUpperCase(), createdAt: 0, updatedAt: 0 }
    }
  }
  return { players, tournaments, year: YEAR }
}

/** A room of `x`, `y` and `z` with six matches on three days. */
function smallRoom(): WrappedInput {
  const saturday = tournament({
    id: 'sat',
    players: ['x', 'y', 'z'],
    maxScore: 7,
    startedAt: at(0, 10, 18, 0),
    results: [
      { w: 'x', l: 'y', score: 6, at: at(0, 10, 18, 2) },
      { w: 'y', l: 'x', score: 0, at: at(0, 10, 18, 4) },
      { w: 'x', l: 'z', score: 3, at: at(0, 10, 18, 7) },
    ],
  })
  const sundayQuick = tournament({
    id: 'sun',
    players: ['x', 'y'],
    startedAt: at(0, 11, 9, 0),
    results: [
      { w: 'x', l: 'y', score: null, at: at(0, 11, 9, 1) },
      { w: 'x', l: 'y', score: null, at: at(0, 11, 9, 3) },
    ],
  })
  const monday = tournament({
    id: 'mon',
    players: ['y', 'z'],
    maxScore: 11,
    startedAt: at(2, 2, 20, 0),
    results: [{ w: 'y', l: 'z', score: 10, at: at(2, 2, 20, 5) }],
  })
  const lastYear = tournament({
    id: 'old',
    players: ['x', 'y'],
    results: wins('x', 'y', 3, new Date(2025, 5, 1, 12).getTime()),
  })
  return input([saturday, sundayQuick, monday, lastYear])
}

describe('roomWrapped totals', () => {
  test('counts matches, tournaments, players and days of the year only', () => {
    const room = roomWrapped(smallRoom())
    expect(room.year).toBe(YEAR)
    expect(room.matches).toBe(6)
    expect(room.tournaments).toBe(3)
    expect(room.players).toBe(3)
    expect(room.matchDays).toBe(3)
    expect(room.firstMatchAt).toBe(at(0, 10, 18, 2))
    expect(room.lastMatchAt).toBe(at(2, 2, 20, 5))
  })

  test('adds up the points of both players, leaving out win-only results', () => {
    const room = roomWrapped(smallRoom())
    // 7–6, 7–0, 7–3 and 11–10.
    expect(room.points).toBe(13 + 7 + 10 + 21)
    expect(room.scoredMatches).toBe(4)
  })

  test('adds up the estimated time at the table', () => {
    // Gaps of 2, 2, 3 minutes, then 1 and 2, then 5.
    expect(roomWrapped(smallRoom()).seconds).toBe(120 + 120 + 180 + 60 + 120 + 300)
  })

  test('buckets matches by local month, weekday and hour', () => {
    const room = roomWrapped(smallRoom())
    expect(room.byMonth).toEqual([5, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0])
    // 10 January 2026 is a Saturday, 2 March a Monday.
    expect(room.byWeekday).toEqual([2, 1, 0, 0, 0, 0, 3])
    expect(room.byHour[18]).toBe(3)
    expect(room.byHour[9]).toBe(2)
    expect(room.byHour[20]).toBe(1)
    expect(room.byHour.reduce((sum, n) => sum + n, 0)).toBe(6)
  })

  test('counts one-point finishes and shutouts, never win-only results', () => {
    const room = roomWrapped(smallRoom())
    // 7–6 and 11–10.
    expect(room.deciders).toBe(2)
    // 7–0.
    expect(room.shutouts).toBe(1)
  })

  test('the biggest day has the most matches', () => {
    expect(roomWrapped(smallRoom()).biggestDay).toEqual({ day: at(0, 10, 0), matches: 3 })
  })

  test('of two equally big days the later one wins', () => {
    const t = tournament({
      id: 't',
      players: ['x', 'y'],
      results: [
        ...wins('x', 'y', 2, at(1, 5)),
        ...wins('x', 'y', 2, at(1, 7)),
        ...wins('x', 'y', 1, at(1, 9)),
      ],
    })
    expect(roomWrapped(input([t])).biggestDay).toEqual({ day: at(1, 7, 0), matches: 2 })
  })

  test('an empty year is all zeros and nulls', () => {
    const room = roomWrapped({ players: {}, tournaments: [], year: YEAR })
    expect(room.matches).toBe(0)
    expect(room.players).toBe(0)
    expect(room.firstMatchAt).toBeNull()
    expect(room.lastMatchAt).toBeNull()
    expect(room.biggestDay).toBeNull()
    expect(room.byMonth).toHaveLength(12)
    expect(room.byWeekday).toHaveLength(7)
    expect(room.byHour).toHaveLength(24)
    expect(room.roster).toEqual([])
    expect(room.titles).toEqual([])
    expect(room.topPairing).toBeNull()
    expect(room.closestPairing).toBeNull()
    expect(room.upset).toBeNull()
    expect(room.improved).toEqual([])
  })
})

describe('roomWrapped leaderboards', () => {
  test('roster: most matches first, then by name, with match days', () => {
    // x: 5 matches on 2 days, y: 5 on 3, z: 2 on 2.
    expect(roomWrapped(smallRoom()).roster).toEqual([
      { playerId: 'x', name: 'X', value: 5, of: 2 },
      { playerId: 'y', name: 'Y', value: 5, of: 3 },
      { playerId: 'z', name: 'Z', value: 2, of: 2 },
    ])
  })

  test('winRate: only players with 20 matches, more matches first on a tie', () => {
    const t = tournament({
      id: 't',
      players: ['a', 'b', 'c', 'd', 'p', 'q', 'r', 's'],
      results: [
        // a 15–5 b: 20 matches each.
        ...wins('a', 'b', 15, at(1, 1)),
        ...wins('b', 'a', 5, at(1, 2)),
        // c 19–0 d: one match short.
        ...wins('c', 'd', 19, at(1, 3)),
        // q 20–20 r and p 10–10 s: all at 50 %.
        ...wins('q', 'r', 20, at(1, 4)),
        ...wins('r', 'q', 20, at(1, 5)),
        ...wins('p', 's', 10, at(1, 6)),
        ...wins('s', 'p', 10, at(1, 7)),
      ],
    })
    expect(roomWrapped(input([t])).winRate).toEqual([
      { playerId: 'a', name: 'A', value: 0.75, of: 20 },
      { playerId: 'q', name: 'Q', value: 0.5, of: 40 },
      { playerId: 'r', name: 'R', value: 0.5, of: 40 },
      { playerId: 'p', name: 'P', value: 0.5, of: 20 },
      { playerId: 's', name: 'S', value: 0.5, of: 20 },
      { playerId: 'b', name: 'B', value: 0.25, of: 20 },
    ])
  })

  test('streaks: longest run of wins per player, only from three wins', () => {
    const t = tournament({
      id: 't',
      players: ['a', 'b', 'e', 'f'],
      results: [
        // a wins 4, b answers with 3.
        ...wins('a', 'b', 4, at(1, 1)),
        ...wins('b', 'a', 3, at(1, 2)),
        // e never wins more than twice in a row.
        ...wins('e', 'f', 2, at(1, 3)),
        ...wins('f', 'e', 1, at(1, 4)),
        ...wins('e', 'f', 2, at(1, 5)),
      ],
    })
    expect(roomWrapped(input([t])).streaks).toEqual([
      { playerId: 'a', name: 'A', value: 4 },
      { playerId: 'b', name: 'B', value: 3 },
    ])
  })

  test('a streak runs across tournaments and is broken by a loss in between', () => {
    const first = tournament({ id: 't1', players: ['a', 'b'], results: wins('a', 'b', 2, at(1, 1)) })
    const second = tournament({ id: 't2', players: ['a', 'c'], results: wins('a', 'c', 2, at(1, 3)) })
    expect(roomWrapped(input([second, first])).streaks).toEqual([
      { playerId: 'a', name: 'A', value: 4 },
    ])

    const between = tournament({ id: 't3', players: ['a', 'c'], results: wins('c', 'a', 1, at(1, 2)) })
    expect(roomWrapped(input([second, first, between])).streaks).toEqual([])
  })

  test('clutch: share of deciders won, only from ten deciders, more deciders first on a tie', () => {
    const t = tournament({
      id: 't',
      players: ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'],
      maxScore: 7,
      results: [
        // a 7–3 b in deciders, plus clear results that do not count.
        ...wins('a', 'b', 7, at(1, 1), 6),
        ...wins('b', 'a', 3, at(1, 2), 6),
        ...wins('b', 'a', 5, at(1, 3), 2),
        // c 9–0 d: one decider short.
        ...wins('c', 'd', 9, at(1, 4), 6),
        // e 5–5 f and g 6–6 h: all at 50 %. e and f have more matches, g and h more deciders.
        ...wins('e', 'f', 5, at(1, 5), 6),
        ...wins('f', 'e', 5, at(1, 6), 6),
        ...wins('e', 'f', 6, at(1, 7), 2),
        ...wins('g', 'h', 6, at(1, 8), 6),
        ...wins('h', 'g', 6, at(1, 9), 6),
      ],
    })
    expect(roomWrapped(input([t])).clutch).toEqual([
      { playerId: 'a', name: 'A', value: 7, of: 10 },
      { playerId: 'g', name: 'G', value: 6, of: 12 },
      { playerId: 'h', name: 'H', value: 6, of: 12 },
      { playerId: 'e', name: 'E', value: 5, of: 10 },
      { playerId: 'f', name: 'F', value: 5, of: 10 },
      { playerId: 'b', name: 'B', value: 3, of: 10 },
    ])
  })
})

describe('roomWrapped titles', () => {
  /** A four-player league: `first` beats everyone, `second` the other two, `third` the last. */
  function league(id: string, order: [PlayerId, PlayerId, PlayerId, PlayerId], start: number) {
    const [first, second, third, last] = order
    return tournament({
      id,
      players: ['a', 'b', 'c', 'd'],
      completedAt: start + 3_600_000,
      results: [
        ...wins(first, second, 1, start),
        ...wins(first, third, 1, start + 120_000),
        ...wins(first, last, 1, start + 240_000),
        ...wins(second, third, 1, start + 360_000),
        ...wins(second, last, 1, start + 480_000),
        ...wins(third, last, 1, start + 600_000),
      ],
    })
  }

  test('lists only title holders, most titles first, with tournaments entered', () => {
    const room = roomWrapped(
      input([
        league('t1', ['a', 'b', 'c', 'd'], at(3, 1)),
        league('t2', ['b', 'a', 'c', 'd'], at(3, 2)),
        league('t3', ['a', 'c', 'b', 'd'], at(3, 3)),
      ]),
    )
    expect(room.titles).toEqual([
      { playerId: 'a', name: 'A', value: 2, of: 3 },
      { playerId: 'b', name: 'B', value: 1, of: 3 },
    ])
  })

  test('ignores tournaments with two players, unfinished ones and other years', () => {
    const duel = tournament({
      id: 'duel',
      players: ['a', 'b'],
      completedAt: at(3, 1, 13),
      results: wins('a', 'b', 1, at(3, 1)),
    })
    const running = { ...league('run', ['a', 'b', 'c', 'd'], at(3, 2)), status: 'running' as const }
    const lastYear = league('old', ['a', 'b', 'c', 'd'], new Date(2025, 3, 1, 12).getTime())
    expect(roomWrapped(input([duel, running, lastYear])).titles).toEqual([])
  })

  test('a knockout title goes to the champion', () => {
    const cup = tournament({
      id: 'cup',
      mode: 'knockout',
      players: ['a', 'b', 'c', 'd'],
      completedAt: at(3, 1, 13),
      results: [
        { w: 'a', l: 'd', at: at(3, 1, 12, 0), round: 1 },
        { w: 'b', l: 'c', at: at(3, 1, 12, 2), round: 1 },
        { w: 'b', l: 'a', at: at(3, 1, 12, 4), round: 2 },
      ],
    })
    expect(roomWrapped(input([cup])).titles).toEqual([{ playerId: 'b', name: 'B', value: 1, of: 1 }])
  })
})

describe('roomWrapped pairings', () => {
  test('topPairing: most matches, leader first', () => {
    const t = tournament({
      id: 't',
      players: ['a', 'b', 'c'],
      results: [
        ...wins('a', 'b', 1, at(1, 1)),
        ...wins('b', 'a', 5, at(1, 2)),
        ...wins('a', 'c', 4, at(1, 3)),
      ],
    })
    expect(roomWrapped(input([t])).topPairing).toEqual({
      a: 'b',
      aName: 'B',
      b: 'a',
      bName: 'A',
      aWins: 5,
      bWins: 1,
      matches: 6,
    })
  })

  test('topPairing: of two pairings with the same number of matches the more even one', () => {
    const t = tournament({
      id: 't',
      players: ['a', 'b', 'c', 'd'],
      results: [
        ...wins('a', 'b', 5, at(1, 1)),
        ...wins('b', 'a', 1, at(1, 2)),
        ...wins('d', 'c', 3, at(1, 3)),
        ...wins('c', 'd', 3, at(1, 4)),
      ],
    })
    // Level on wins, so the names decide who comes first.
    expect(roomWrapped(input([t])).topPairing).toEqual({
      a: 'c',
      aName: 'C',
      b: 'd',
      bName: 'D',
      aWins: 3,
      bWins: 3,
      matches: 6,
    })
  })

  test('closestPairing: the most even pairing with at least ten matches', () => {
    const t = tournament({
      id: 't',
      players: ['e', 'f', 'g', 'h', 'i', 'j'],
      results: [
        // e 6–4 f.
        ...wins('e', 'f', 6, at(1, 1)),
        ...wins('f', 'e', 4, at(1, 2)),
        // g 7–5 h: the closest with enough matches.
        ...wins('g', 'h', 7, at(1, 3)),
        ...wins('h', 'g', 5, at(1, 4)),
        // i 5–4 j: closer still, but one match short.
        ...wins('i', 'j', 5, at(1, 5)),
        ...wins('j', 'i', 4, at(1, 6)),
      ],
    })
    const room = roomWrapped(input([t]))
    expect(room.closestPairing).toEqual({
      a: 'g',
      aName: 'G',
      b: 'h',
      bName: 'H',
      aWins: 7,
      bWins: 5,
      matches: 12,
    })
    // The busiest pairing is a different question.
    expect(room.topPairing?.matches).toBe(12)
  })

  test('closestPairing: more matches break a tie, and nine matches are not enough', () => {
    const level = tournament({
      id: 't',
      players: ['e', 'f', 'g', 'h'],
      results: [
        ...wins('e', 'f', 5, at(1, 1)),
        ...wins('f', 'e', 5, at(1, 2)),
        ...wins('g', 'h', 6, at(1, 3)),
        ...wins('h', 'g', 6, at(1, 4)),
      ],
    })
    expect(roomWrapped(input([level])).closestPairing?.a).toBe('g')

    const tooFew = tournament({
      id: 't',
      players: ['i', 'j'],
      results: [...wins('i', 'j', 5, at(1, 5)), ...wins('j', 'i', 4, at(1, 6))],
    })
    expect(roomWrapped(input([tooFew])).closestPairing).toBeNull()
  })
})

describe('roomWrapped upset', () => {
  /** s and w play each other only: s wins `sWins`, then w wins `wWins`. */
  function duel(sWins: number, wWins: number): WrappedInput {
    const t = tournament({
      id: 't',
      players: ['s', 'w'],
      results: [...wins('s', 'w', sWins, at(1, 1)), ...wins('w', 's', wWins, at(1, 2))],
    })
    return input([t])
  }

  test('is the win against the biggest win-rate gap, the latest one on a tie', () => {
    const upset = roomWrapped(duel(16, 4)).upset
    expect(upset?.winnerRate).toBe(0.2)
    expect(upset?.loserRate).toBe(0.8)
    expect(upset?.match.winnerName).toBe('W')
    expect(upset?.match.loserName).toBe('S')
    // The last of w's four wins.
    expect(upset?.match.playedAt).toBe(at(1, 2, 12, 6))
  })

  test('is null when nobody beat a clearly stronger player', () => {
    // 55 % vs 45 %.
    expect(roomWrapped(duel(11, 9)).upset).toBeNull()
  })

  test('is null when the players have fewer than 20 matches', () => {
    expect(roomWrapped(duel(15, 4)).upset).toBeNull()
  })
})

describe('roomWrapped improved', () => {
  /**
   * a against b over two halves of `half` matches each: a wins `firstWins` of
   * the first half and `secondWins` of the second.
   */
  function twoHalves(half: number, firstWins: number, secondWins: number): WrappedInput {
    const t = tournament({
      id: 't',
      players: ['a', 'b'],
      results: [
        ...wins('a', 'b', firstWins, at(1, 1)),
        ...wins('b', 'a', half - firstWins, at(1, 2)),
        ...wins('a', 'b', secondWins, at(6, 1)),
        ...wins('b', 'a', half - secondWins, at(6, 2)),
      ],
    })
    return input([t])
  }

  test('lists players whose second half was better, with both win rates', () => {
    // a: 25 % → 75 %. b mirrors that and got worse.
    expect(roomWrapped(twoHalves(20, 5, 15)).improved).toEqual([
      { playerId: 'a', name: 'A', before: 0.25, after: 0.75 },
    ])
  })

  test('a gain of exactly five points counts, no gain does not', () => {
    // 30 % → 35 %; 0.35 − 0.3 is just below 0.05 in floating point.
    expect(roomWrapped(twoHalves(20, 6, 7)).improved.map((i) => i.playerId)).toEqual(['a'])
    expect(roomWrapped(twoHalves(20, 6, 6)).improved).toEqual([])
  })

  test('needs 40 matches', () => {
    // 39 matches: 19 + 20.
    const t = tournament({
      id: 't',
      players: ['a', 'b'],
      results: [...wins('b', 'a', 19, at(1, 1)), ...wins('a', 'b', 20, at(6, 1))],
    })
    expect(roomWrapped(input([t])).improved).toEqual([])
  })

  test('the biggest gain comes first', () => {
    const t = tournament({
      id: 't',
      players: ['a', 'b', 'c', 'd'],
      results: [
        // a: 0 % → 50 % against b.
        ...wins('b', 'a', 20, at(1, 1)),
        ...wins('a', 'b', 10, at(6, 1)),
        ...wins('b', 'a', 10, at(6, 2)),
        // c: 0 % → 100 % against d.
        ...wins('d', 'c', 20, at(1, 3)),
        ...wins('c', 'd', 20, at(6, 3)),
      ],
    })
    expect(roomWrapped(input([t])).improved.map((i) => i.playerId)).toEqual(['c', 'a'])
  })
})
