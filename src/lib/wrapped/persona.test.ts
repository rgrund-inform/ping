import { describe, expect, test } from 'bun:test'
import type { PlayerYear, YearStats } from './matches'
import {
  assignPersonas,
  personaScores,
  yearPersonas,
  type PersonaContender,
  type PersonaScores,
} from './persona'
import type { Upset, WrappedMatch } from './types'

function contender(id: string, matches: number, scores: PersonaScores): PersonaContender {
  return { playerId: id, name: id.toUpperCase(), matches, scores }
}

const someMatch: WrappedMatch = {
  id: 'm',
  tournamentId: 't',
  tournamentName: 'T',
  winner: 'x',
  loser: 'y',
  loserScore: 5,
  maxScore: 11,
  playedAt: 0,
  seconds: 120,
}

const someUpset: Upset = {
  match: {
    winnerId: 'x',
    winnerName: 'X',
    loserId: 'y',
    loserName: 'Y',
    maxScore: 11,
    loserScore: 5,
    playedAt: 0,
    tournamentName: 'T',
  },
  winnerRate: 0.3,
  loserRate: 0.7,
}

/** A regular without any special merit; `matchCount` sets the length of `matches`. */
function playerYear(
  id: string,
  matchCount: number,
  overrides: Partial<PlayerYear> = {},
): PlayerYear {
  return {
    playerId: id,
    name: id.toUpperCase(),
    matches: new Array<WrappedMatch>(matchCount).fill(someMatch),
    wins: 0,
    losses: 0,
    winRate: 0.5,
    matchDays: 4,
    scoredMatches: 0,
    deciders: { wins: 0, losses: 0 },
    longestStreak: null,
    halves: { before: 0.5, after: 0.5 },
    titles: { won: 0, podiums: 0, entered: 0 },
    upsetWins: [],
    ...overrides,
  }
}

describe('personaScores', () => {
  test('everyone has a sharpshooter and a regular score, nothing else by default', () => {
    expect(personaScores(playerYear('x', 20, { winRate: 0.6, matchDays: 7 }))).toEqual({
      sharpshooter: 0.6,
      regular: 7,
    })
  })

  test('champion: titles won, from the first title', () => {
    const won = { won: 2, podiums: 3, entered: 5 }
    expect(personaScores(playerYear('x', 20, { titles: won })).champion).toBe(2)
    const podiumOnly = { won: 0, podiums: 3, entered: 5 }
    expect(personaScores(playerYear('x', 20, { titles: podiumOnly })).champion).toBeUndefined()
  })

  test('closer: share of deciders won, from ten deciders', () => {
    const ten = playerYear('x', 20, { deciders: { wins: 7, losses: 3 } })
    expect(personaScores(ten).closer).toBe(0.7)
    const nine = playerYear('x', 20, { deciders: { wins: 7, losses: 2 } })
    expect(personaScores(nine).closer).toBeUndefined()
  })

  test('riser: the gain between the halves, from 40 matches and only a real gain', () => {
    const gain = { before: 0.25, after: 0.75 }
    expect(personaScores(playerYear('x', 40, { halves: gain })).riser).toBe(0.5)
    expect(personaScores(playerYear('x', 39, { halves: gain })).riser).toBeUndefined()
    const level = { before: 0.5, after: 0.5 }
    expect(personaScores(playerYear('x', 40, { halves: level })).riser).toBeUndefined()
  })

  test('giant-killer: number of upset wins, from the first', () => {
    const killer = playerYear('x', 20, { upsetWins: [someUpset, someUpset] })
    expect(personaScores(killer)['giant-killer']).toBe(2)
    expect(personaScores(playerYear('x', 20))['giant-killer']).toBeUndefined()
  })

  test('streak: longest run of wins, from three', () => {
    const three = playerYear('x', 20, { longestStreak: { n: 3, from: 0, to: 0 } })
    expect(personaScores(three).streak).toBe(3)
    const two = playerYear('x', 20, { longestStreak: { n: 2, from: 0, to: 0 } })
    expect(personaScores(two).streak).toBeUndefined()
  })

  test('thriller: share of scored matches that were deciders, from 20 scored matches', () => {
    const deciders = { wins: 3, losses: 2 }
    expect(personaScores(playerYear('x', 30, { scoredMatches: 20, deciders })).thriller).toBe(0.25)
    // Plenty of matches, but most of them win-only.
    expect(
      personaScores(playerYear('x', 30, { scoredMatches: 19, deciders })).thriller,
    ).toBeUndefined()
  })
})

describe('assignPersonas', () => {
  test('gives every contender a different persona where the stats allow it', () => {
    const personas = assignPersonas([
      contender('a', 50, { champion: 2, sharpshooter: 0.8, regular: 10 }),
      contender('b', 40, { sharpshooter: 0.7, regular: 12, streak: 6 }),
      contender('c', 30, { sharpshooter: 0.5, regular: 8, closer: 0.6 }),
      contender('d', 20, { sharpshooter: 0.4, regular: 5 }),
    ])
    // a leads champion and sharpshooter; champion comes first in the persona order.
    expect(personas.get('a')).toEqual({ key: 'champion', rank: 1, of: 1 })
    // b leads regular and streak; regular comes first.
    expect(personas.get('b')).toEqual({ key: 'regular', rank: 1, of: 4 })
    expect(personas.get('c')).toEqual({ key: 'closer', rank: 1, of: 1 })
    // d leads nothing and takes the best persona still free in this round.
    expect(personas.get('d')).toEqual({ key: 'sharpshooter', rank: 4, of: 4 })
  })

  test('a better rank beats the persona order', () => {
    const personas = assignPersonas([
      contender('a', 30, { sharpshooter: 0.9, regular: 5 }),
      contender('b', 30, { sharpshooter: 0.6, regular: 9, streak: 5 }),
      contender('c', 30, { sharpshooter: 0.7, regular: 7, streak: 8 }),
    ])
    expect(personas.get('a')).toEqual({ key: 'sharpshooter', rank: 1, of: 3 })
    expect(personas.get('b')).toEqual({ key: 'regular', rank: 1, of: 3 })
    // c is second in sharpshooter and regular but first in streak.
    expect(personas.get('c')).toEqual({ key: 'streak', rank: 1, of: 2 })
  })

  test('starts a new round with all personas when the current one has nothing left', () => {
    const personas = assignPersonas([
      contender('a', 20, { sharpshooter: 0.9, regular: 10 }),
      contender('b', 20, { sharpshooter: 0.8, regular: 9 }),
      contender('c', 20, { sharpshooter: 0.7, regular: 8 }),
      contender('d', 20, { sharpshooter: 0.6, regular: 7 }),
    ])
    // Round 1: a and b. Round 2: c and d.
    expect(personas.get('a')).toEqual({ key: 'sharpshooter', rank: 1, of: 4 })
    expect(personas.get('b')).toEqual({ key: 'regular', rank: 2, of: 4 })
    expect(personas.get('c')).toEqual({ key: 'sharpshooter', rank: 3, of: 4 })
    expect(personas.get('d')).toEqual({ key: 'regular', rank: 4, of: 4 })
  })

  test('equal scores share a rank; the more active player picks first, then the name', () => {
    const personas = assignPersonas([
      contender('a', 20, { champion: 2, sharpshooter: 0.5, regular: 5 }),
      contender('b', 30, { champion: 2, sharpshooter: 0.5, regular: 5 }),
      contender('c', 20, { champion: 2, sharpshooter: 0.5, regular: 5 }),
    ])
    expect(personas.get('b')).toEqual({ key: 'champion', rank: 1, of: 3 })
    expect(personas.get('a')).toEqual({ key: 'sharpshooter', rank: 1, of: 3 })
    expect(personas.get('c')).toEqual({ key: 'regular', rank: 1, of: 3 })
  })

  test('the rank after a shared rank skips ahead', () => {
    const personas = assignPersonas([
      contender('a', 20, { sharpshooter: 0.5 }),
      contender('b', 20, { sharpshooter: 0.5 }),
      contender('c', 20, { sharpshooter: 0.4 }),
    ])
    expect(personas.get('a')?.rank).toBe(1)
    expect(personas.get('b')?.rank).toBe(1)
    expect(personas.get('c')?.rank).toBe(3)
  })

  test('is independent of the input order', () => {
    const contenders = [
      contender('a', 50, { champion: 2, sharpshooter: 0.8, regular: 10 }),
      contender('b', 40, { sharpshooter: 0.7, regular: 12, streak: 6 }),
      contender('c', 30, { sharpshooter: 0.5, regular: 8, closer: 0.6 }),
      contender('d', 20, { sharpshooter: 0.4, regular: 5 }),
    ]
    const forwards = assignPersonas(contenders)
    const backwards = assignPersonas([...contenders].reverse())
    for (const c of contenders) {
      expect(backwards.get(c.playerId)).toEqual(forwards.get(c.playerId)!)
    }
  })

  test('a contender without any score is a guest', () => {
    const personas = assignPersonas([contender('a', 20, {}), contender('b', 20, { regular: 3 })])
    expect(personas.get('a')).toEqual({ key: 'guest', rank: null, of: null })
    expect(personas.get('b')).toEqual({ key: 'regular', rank: 1, of: 1 })
  })

  test('no contenders, no personas', () => {
    expect(assignPersonas([]).size).toBe(0)
  })
})

describe('yearPersonas', () => {
  function stats(players: PlayerYear[]): YearStats {
    return {
      year: 2026,
      matches: [],
      players,
      byId: new Map(players.map((p) => [p.playerId, p])),
      matchDays: 0,
      titles: new Map(),
      upsets: [],
    }
  }

  test('players below 20 matches are guests and are not ranked against', () => {
    const personas = yearPersonas(
      stats([
        playerYear('a', 20, { winRate: 0.6 }),
        playerYear('b', 20, { winRate: 0.4, matchDays: 9 }),
        // The best win rate of all, but only a guest.
        playerYear('g', 19, { winRate: 1 }),
      ]),
    )
    expect(personas.get('g')).toEqual({ key: 'guest', rank: null, of: null })
    expect(personas.get('a')).toEqual({ key: 'sharpshooter', rank: 1, of: 2 })
    expect(personas.get('b')).toEqual({ key: 'regular', rank: 1, of: 2 })
  })

  test('eight regulars with one merit each get eight different personas', () => {
    const personas = yearPersonas(
      stats([
        playerYear('a', 40, { titles: { won: 1, podiums: 1, entered: 1 } }),
        playerYear('b', 40, { winRate: 0.9 }),
        playerYear('c', 40, { matchDays: 30 }),
        playerYear('d', 40, { deciders: { wins: 9, losses: 1 } }),
        playerYear('e', 40, { halves: { before: 0.2, after: 0.6 } }),
        playerYear('f', 40, { upsetWins: [someUpset] }),
        playerYear('g', 40, { longestStreak: { n: 7, from: 0, to: 0 } }),
        playerYear('h', 40, { scoredMatches: 40, deciders: { wins: 4, losses: 4 } }),
      ]),
    )
    const keys = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'].map((id) => personas.get(id)?.key)
    expect(keys).toEqual([
      'champion',
      'sharpshooter',
      'regular',
      'closer',
      'riser',
      'giant-killer',
      'streak',
      'thriller',
    ])
  })
})
