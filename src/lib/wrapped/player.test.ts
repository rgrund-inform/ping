import { describe, expect, test } from 'bun:test'
import type { Match, Player, PlayerId, Tournament } from '../../types'
import { playerWrapped } from './player'
import type { PlayerWrapped, WrappedInput } from './types'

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
}

function tournament(opts: {
  id: string
  players: PlayerId[]
  results: Result[]
  maxScore?: number
  startedAt?: number
  completedAt?: number
}): Tournament {
  const matches: Match[] = opts.results.map((r, i) => {
    // Alternate the winner's side so both are exercised.
    const winnerIsA = i % 2 === 0
    return {
      id: `${opts.id}-${i}`,
      round: 1,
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
    mode: 'round-robin',
    maxScore: opts.maxScore ?? 11,
    status: 'completed',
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

/** The story of `id`, which must exist. */
function wrapped(input: WrappedInput, id: PlayerId): PlayerWrapped {
  const result = playerWrapped(input, id)
  if (!result) throw new Error(`no story for ${id}`)
  return result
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
    players: ['x', 'y', 'z'],
    startedAt: at(0, 11, 9, 0),
    results: [
      { w: 'x', l: 'y', score: null, at: at(0, 11, 9, 1) },
      { w: 'y', l: 'z', score: null, at: at(0, 11, 9, 3) },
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
    players: ['x', 'y', 'v'],
    results: [
      ...wins('x', 'y', 3, new Date(2025, 5, 1, 12).getTime()),
      ...wins('v', 'y', 1, new Date(2025, 5, 2, 12).getTime()),
    ],
  })
  return input([saturday, sundayQuick, monday, lastYear])
}

describe('playerWrapped', () => {
  test('is null for a player without a match in the year', () => {
    expect(playerWrapped(smallRoom(), 'nobody')).toBeNull()
    // v only played last year.
    expect(playerWrapped(smallRoom(), 'v')).toBeNull()
  })

  test('counts matches, wins and losses of the year', () => {
    const x = wrapped(smallRoom(), 'x')
    expect(x.year).toBe(YEAR)
    expect(x.playerId).toBe('x')
    expect(x.name).toBe('X')
    expect(x.matches).toBe(4)
    expect(x.wins).toBe(3)
    expect(x.losses).toBe(1)
    expect(x.winRate).toBe(0.75)
  })

  test('places the player in the room: activity rank, days, tournaments', () => {
    const x = wrapped(smallRoom(), 'x')
    // y has 5 matches, x 4, z 3.
    expect(x.activityRank).toBe(2)
    expect(x.activePlayers).toBe(3)
    expect(x.matchDays).toBe(2)
    expect(x.roomMatchDays).toBe(3)
    expect(x.tournaments).toBe(2)
    expect(wrapped(smallRoom(), 'y').activityRank).toBe(1)
    expect(wrapped(smallRoom(), 'z').activityRank).toBe(3)
  })

  test('adds up time at the table and points, leaving win-only results out of the points', () => {
    const x = wrapped(smallRoom(), 'x')
    // Gaps of 2, 2 and 3 minutes on Saturday, 1 minute on Sunday.
    expect(x.seconds).toBe(120 + 120 + 180 + 60)
    // 7–6, 0–7, 7–3.
    expect(x.pointsFor).toBe(14)
    expect(x.pointsAgainst).toBe(16)
  })

  test('counts deciders and shutouts from the player\'s side', () => {
    const x = wrapped(smallRoom(), 'x')
    expect(x.deciders).toEqual({ wins: 1, losses: 0 })
    expect(x.shutouts).toEqual({ dealt: 0, received: 1 })
    const y = wrapped(smallRoom(), 'y')
    // Lost 6–7 to x, won 11–10 against z.
    expect(y.deciders).toEqual({ wins: 1, losses: 1 })
    expect(y.shutouts).toEqual({ dealt: 1, received: 0 })
  })

  test('a casual player gets no rate-based awards', () => {
    const x = wrapped(smallRoom(), 'x')
    expect(x.halves).toBeNull()
    expect(x.bestMonth).toBeNull()
    expect(x.rival).toBeNull()
    expect(x.bestRecord).toBeNull()
    expect(x.worstRecord).toBeNull()
    expect(x.upsetWin).toBeNull()
    expect(x.perfectDays).toBe(0)
    expect(x.persona).toEqual({ key: 'guest', rank: null, of: null })
    // The opponent met most often needs no minimum.
    expect(x.mostPlayed).toEqual({
      opponentId: 'y',
      opponentName: 'Y',
      matches: 3,
      wins: 2,
      losses: 1,
    })
  })

  test('longestStreak runs across tournaments', () => {
    // x: win, loss, win on Saturday, win on Sunday.
    expect(wrapped(smallRoom(), 'x').longestStreak).toEqual({
      n: 2,
      from: at(0, 10, 18, 7),
      to: at(0, 11, 9, 1),
    })
    // z lost everything.
    expect(wrapped(smallRoom(), 'z').longestStreak).toBeNull()
  })
})

describe('playerWrapped days and months', () => {
  test('busiestDay: most matches', () => {
    expect(wrapped(smallRoom(), 'x').busiestDay).toEqual({ day: at(0, 10, 0), matches: 3, wins: 2 })
  })

  test('busiestDay: on a tie the day with more wins, then the later day', () => {
    const t = tournament({
      id: 't',
      players: ['x', 'y'],
      results: [
        // 2 of 2 won.
        ...wins('x', 'y', 2, at(1, 5)),
        // 1 of 2 won.
        ...wins('x', 'y', 1, at(1, 6, 12, 0)),
        ...wins('y', 'x', 1, at(1, 6, 12, 2)),
      ],
    })
    expect(wrapped(input([t]), 'x').busiestDay).toEqual({ day: at(1, 5, 0), matches: 2, wins: 2 })

    const another = tournament({ id: 'u', players: ['x', 'y'], results: wins('x', 'y', 2, at(1, 7)) })
    expect(wrapped(input([t, another]), 'x').busiestDay?.day).toBe(at(1, 7, 0))
  })

  test('byMonth has matches and wins for all twelve months', () => {
    const byMonth = wrapped(smallRoom(), 'y').byMonth
    expect(byMonth).toHaveLength(12)
    // January: lost to x twice, beat x and z. March: beat z.
    expect(byMonth[0]).toEqual({ matches: 4, wins: 2 })
    expect(byMonth[1]).toEqual({ matches: 0, wins: 0 })
    expect(byMonth[2]).toEqual({ matches: 1, wins: 1 })
  })

  test('bestMonth: best win rate among months with at least five matches', () => {
    const t = tournament({
      id: 't',
      players: ['x', 'y'],
      results: [
        // January: 3 of 5.
        ...wins('x', 'y', 3, at(0, 5)),
        ...wins('y', 'x', 2, at(0, 6)),
        // February: 4 of 4, but one match short.
        ...wins('x', 'y', 4, at(1, 5)),
        // March: 4 of 6.
        ...wins('x', 'y', 4, at(2, 5)),
        ...wins('y', 'x', 2, at(2, 6)),
      ],
    })
    expect(wrapped(input([t]), 'x').bestMonth).toEqual({ month: 2, matches: 6, wins: 4 })
  })

  test('bestMonth: more matches break a tie', () => {
    const t = tournament({
      id: 't',
      players: ['x', 'y'],
      results: [
        // January: 6 of 10.
        ...wins('x', 'y', 6, at(0, 5)),
        ...wins('y', 'x', 4, at(0, 6)),
        // April: 3 of 5.
        ...wins('x', 'y', 3, at(3, 5)),
        ...wins('y', 'x', 2, at(3, 6)),
      ],
    })
    expect(wrapped(input([t]), 'x').bestMonth).toEqual({ month: 0, matches: 10, wins: 6 })
  })

  test('perfectDays: at least four matches and no loss', () => {
    const t = tournament({
      id: 't',
      players: ['x', 'y'],
      results: [
        // Four wins: perfect.
        ...wins('x', 'y', 4, at(1, 1)),
        // Three wins: too few matches.
        ...wins('x', 'y', 3, at(1, 2)),
        // Four wins and a loss.
        ...wins('x', 'y', 4, at(1, 3, 12, 0)),
        ...wins('y', 'x', 1, at(1, 3, 13, 0)),
        // Five wins: perfect.
        ...wins('x', 'y', 5, at(1, 4)),
      ],
    })
    expect(wrapped(input([t]), 'x').perfectDays).toBe(2)
    expect(wrapped(input([t]), 'y').perfectDays).toBe(0)
  })
})

describe('playerWrapped halves', () => {
  /** x against y: x's results in order, 'W' = win, 'L' = loss. */
  function form(results: string): WrappedInput {
    const list: Result[] = [...results].map((r, i) => ({
      w: r === 'W' ? 'x' : 'y',
      l: r === 'W' ? 'y' : 'x',
      at: at(1, 1) + i * 120_000,
    }))
    return input([tournament({ id: 't', players: ['x', 'y'], results: list })])
  }

  test('compares the win rate of the first and the second half from 20 matches', () => {
    // First ten: 2 wins. Last ten: 7 wins.
    const x = wrapped(form('WWLLLLLLLL' + 'WWWWWWWLLL'), 'x')
    expect(x.halves).toEqual({ before: 0.2, after: 0.7 })
  })

  test('is null with 19 matches', () => {
    expect(wrapped(form('WWLLLLLLLL' + 'WWWWWWWLL'), 'x').halves).toBeNull()
  })
})

describe('playerWrapped opponents', () => {
  /** x against four opponents, on separate days. */
  function rivals(): WrappedInput {
    const t = tournament({
      id: 't',
      players: ['x', 'a', 'b', 'c', 'd'],
      results: [
        // 5–1 against a.
        ...wins('x', 'a', 5, at(1, 1)),
        ...wins('a', 'x', 1, at(1, 2)),
        // 1–4 against b.
        ...wins('x', 'b', 1, at(1, 3)),
        ...wins('b', 'x', 4, at(1, 4)),
        // 4–0 against c: one match short of a record.
        ...wins('x', 'c', 4, at(1, 5)),
        // 4–4 against d.
        ...wins('x', 'd', 4, at(1, 6)),
        ...wins('d', 'x', 4, at(1, 7)),
      ],
    })
    return input([t])
  }

  test('mostPlayed is the opponent with the most matches', () => {
    expect(wrapped(rivals(), 'x').mostPlayed).toEqual({
      opponentId: 'd',
      opponentName: 'D',
      matches: 8,
      wins: 4,
      losses: 4,
    })
  })

  test('rival is the most even head-to-head', () => {
    expect(wrapped(rivals(), 'x').rival).toEqual({
      opponentId: 'd',
      opponentName: 'D',
      matches: 8,
      wins: 4,
      losses: 4,
    })
  })

  test('bestRecord and worstRecord need five matches against the opponent', () => {
    const x = wrapped(rivals(), 'x')
    // Not c: 4–0 is only four matches.
    expect(x.bestRecord).toEqual({
      opponentId: 'a',
      opponentName: 'A',
      matches: 6,
      wins: 5,
      losses: 1,
    })
    expect(x.worstRecord).toEqual({
      opponentId: 'b',
      opponentName: 'B',
      matches: 5,
      wins: 1,
      losses: 4,
    })
  })

  test('the records are seen from the player\'s side', () => {
    const a = wrapped(rivals(), 'a')
    expect(a.bestRecord).toBeNull()
    expect(a.worstRecord?.opponentId).toBe('x')
    expect(a.worstRecord?.wins).toBe(1)
    // The only head-to-head with enough matches, however one-sided.
    expect(a.rival?.opponentId).toBe('x')
  })

  test('an even record is neither best nor worst', () => {
    const d = wrapped(rivals(), 'd')
    expect(d.rival?.opponentId).toBe('x')
    expect(d.bestRecord).toBeNull()
    expect(d.worstRecord).toBeNull()
  })

  test('four matches are not enough for a rival', () => {
    const c = wrapped(rivals(), 'c')
    expect(c.mostPlayed?.opponentId).toBe('x')
    expect(c.rival).toBeNull()
    expect(c.worstRecord).toBeNull()
  })

  test('more matches break a tie between equally even rivals', () => {
    const t = tournament({
      id: 't',
      players: ['x', 'd', 'e'],
      results: [
        // 3–3 against d, 4–4 against e.
        ...wins('x', 'd', 3, at(1, 1)),
        ...wins('d', 'x', 3, at(1, 2)),
        ...wins('x', 'e', 4, at(1, 3)),
        ...wins('e', 'x', 4, at(1, 4)),
      ],
    })
    expect(wrapped(input([t]), 'x').rival?.opponentId).toBe('e')
  })

  test('only matches of the year count', () => {
    const old = tournament({
      id: 'old',
      players: ['x', 'c'],
      results: wins('x', 'c', 6, new Date(2025, 5, 1, 12).getTime()),
    })
    const x = wrapped({ ...rivals(), tournaments: [...rivals().tournaments, old] }, 'x')
    // Ten matches against c over both years, but only four in 2026.
    expect(x.mostPlayed?.opponentId).toBe('d')
    expect(x.bestRecord?.opponentId).toBe('a')
  })
})

describe('playerWrapped titles', () => {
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

  test('counts titles, podiums and ranked tournaments', () => {
    const room = input([
      league('t1', ['a', 'b', 'c', 'd'], at(3, 1)),
      league('t2', ['b', 'a', 'c', 'd'], at(3, 2)),
      league('t3', ['b', 'c', 'd', 'a'], at(3, 3)),
    ])
    const a = wrapped(room, 'a')
    expect(a.titles).toBe(1)
    expect(a.podiums).toBe(2)
    expect(a.tournamentsRanked).toBe(3)
    const d = wrapped(room, 'd')
    expect(d.titles).toBe(0)
    // Third of four once, but a podium is at most the top half of the field.
    expect(d.podiums).toBe(0)
    expect(d.tournamentsRanked).toBe(3)
  })

  test('a tournament with two players is not ranked', () => {
    const duel = tournament({
      id: 'duel',
      players: ['a', 'b'],
      completedAt: at(3, 1, 13),
      results: wins('a', 'b', 1, at(3, 1)),
    })
    const a = wrapped(input([duel]), 'a')
    expect(a.titles).toBe(0)
    expect(a.podiums).toBe(0)
    expect(a.tournamentsRanked).toBe(0)
  })
})

describe('playerWrapped upsetWin and persona', () => {
  /** s and w play each other only: s wins `sWins`, then w wins `wWins`. */
  function duel(sWins: number, wWins: number): WrappedInput {
    const t = tournament({
      id: 't',
      players: ['s', 'w'],
      results: [...wins('s', 'w', sWins, at(1, 1)), ...wins('w', 's', wWins, at(1, 2))],
    })
    return input([t])
  }

  test('upsetWin is the player\'s win against the biggest win-rate gap', () => {
    const upset = wrapped(duel(16, 4), 'w').upsetWin
    expect(upset?.match.winnerId).toBe('w')
    expect(upset?.match.loserId).toBe('s')
    expect(upset?.winnerRate).toBe(0.2)
    expect(upset?.loserRate).toBe(0.8)
    // The favourite has no upset of their own.
    expect(wrapped(duel(16, 4), 's').upsetWin).toBeNull()
  })

  test('upsetWin is null below the gap or below 20 matches', () => {
    expect(wrapped(duel(11, 9), 'w').upsetWin).toBeNull()
    expect(wrapped(duel(15, 4), 'w').upsetWin).toBeNull()
  })

  test('regulars get a ranked persona', () => {
    // Both have 20 matches. s leads the win rate; w shares the lead in match days.
    expect(wrapped(duel(16, 4), 's').persona).toEqual({ key: 'sharpshooter', rank: 1, of: 2 })
    expect(wrapped(duel(16, 4), 'w').persona).toEqual({ key: 'regular', rank: 1, of: 2 })
  })

  test('with 19 matches a player is a guest', () => {
    expect(wrapped(duel(15, 4), 's').persona).toEqual({ key: 'guest', rank: null, of: null })
  })
})
