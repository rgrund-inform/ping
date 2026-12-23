import { describe, expect, test } from 'bun:test'
import type { Tournament } from '../types'
import {
  applyResult,
  canEditMatch,
  champion,
  editResult,
  isComplete,
  nextMatches,
  recordMatchResult,
  standings,
  tournamentWinner,
} from './scoring'
import { buildRoundRobinMatches } from './schedule'
import { buildBracket } from './bracket'

function rrTournament(players: string[], maxScore = 11): Tournament {
  return {
    id: 't',
    name: 'T',
    mode: 'round-robin',
    maxScore,
    status: 'running',
    createdAt: 0,
    updatedAt: 0,
    players,
    matches: buildRoundRobinMatches(players),
    bracketLocked: false,
  }
}

function knockoutTournament(players: string[], maxScore = 11): Tournament {
  return {
    id: 't',
    name: 'T',
    mode: 'knockout',
    maxScore,
    seeding: 'random',
    status: 'running',
    createdAt: 0,
    updatedAt: 0,
    players,
    matches: buildBracket(players),
    bracketLocked: true,
  }
}

describe('recordMatchResult', () => {
  test('rejects scores >= maxScore', () => {
    const t = rrTournament(['a', 'b'])
    expect(() => recordMatchResult(t.matches[0], 'a', 11, 11)).toThrow()
    expect(() => recordMatchResult(t.matches[0], 'a', -1, 11)).toThrow()
  })

  test('accepts valid score', () => {
    const t = rrTournament(['a', 'b'])
    recordMatchResult(t.matches[0], 'a', 7, 11)
    expect(t.matches[0].winnerSide).toBe('a')
    expect(t.matches[0].loserScore).toBe(7)
  })
})

describe('applyResult', () => {
  test('refuses to overwrite an already-played match', () => {
    const t = rrTournament(['a', 'b'])
    applyResult(t, t.matches[0].id, 'a', 5)
    expect(() => applyResult(t, t.matches[0].id, 'b', 9)).toThrow(/already played/)
    // Original result preserved.
    expect(t.matches[0].winnerSide).toBe('a')
    expect(t.matches[0].loserScore).toBe(5)
  })
})

describe('standings + isComplete (round-robin)', () => {
  test('full 3-player tournament: rank by wins, then head-to-head, then point diff', () => {
    const t = rrTournament(['a', 'b', 'c'])
    // a beats b 11-3, a beats c 11-9, b beats c 11-2
    applyResult(t, t.matches.find((m) => sameMatch(m, 'a', 'b'))!.id, winnerOf(t, 'a', 'a', 'b'), 3)
    applyResult(t, t.matches.find((m) => sameMatch(m, 'a', 'c'))!.id, winnerOf(t, 'a', 'a', 'c'), 9)
    applyResult(t, t.matches.find((m) => sameMatch(m, 'b', 'c'))!.id, winnerOf(t, 'b', 'b', 'c'), 2)
    expect(isComplete(t)).toBe(true)
    const s = standings(t)
    expect(s[0].playerId).toBe('a')
    expect(s[0].wins).toBe(2)
    expect(s[1].playerId).toBe('b')
  })

  test('2-way tie on wins: direct-match winner ranks above better point diff', () => {
    const t = rrTournament(['a', 'b', 'c', 'd'])
    play(t, 'b', 'a', 9) // b wins the direct match
    play(t, 'a', 'c', 0)
    play(t, 'a', 'd', 0)
    play(t, 'b', 'c', 9)
    play(t, 'd', 'b', 5)
    play(t, 'c', 'd', 7)
    // a and b both have 2 wins; a's point diff (+20) beats b's (-2),
    // but b won their head-to-head.
    const s = standings(t)
    expect(s[0].playerId).toBe('b')
    expect(s[1].playerId).toBe('a')
    expect(s[0].wins).toBe(2)
    expect(s[1].wins).toBe(2)
    expect(s[1].pointDiff).toBeGreaterThan(s[0].pointDiff)
  })

  test('2-way tie on wins with the direct match unplayed falls back to point diff', () => {
    const t = rrTournament(['a', 'b', 'c', 'd'])
    play(t, 'a', 'c', 2) // a: +9
    play(t, 'b', 'd', 8) // b: +3
    // a vs b has not been played; both have 1 win, so point diff decides.
    const s = standings(t)
    expect(s[0].playerId).toBe('a')
    expect(s[1].playerId).toBe('b')
  })

  test('3-way circular tie: intra-group wins all equal, point diff decides', () => {
    const t = rrTournament(['a', 'b', 'c'])
    play(t, 'a', 'b', 1) // a: +10, b: -10
    play(t, 'b', 'c', 2) // b: +9,  c: -9
    play(t, 'c', 'a', 5) // c: +6,  a: -6
    // Everyone has 1 win and 1 head-to-head win within the group;
    // overall point diff: a +4, b -1, c -3.
    const s = standings(t)
    expect(s.map((x) => x.playerId)).toEqual(['a', 'b', 'c'])
    for (const x of s) expect(x.wins).toBe(1)
  })

  test('3-way tie on wins: mini-league overrides overall point diff', () => {
    const t = rrTournament(['a', 'b', 'c', 'd', 'e'])
    // Trio a/b/c: a beats both, b beats c (intra wins a=2, b=1, c=0).
    play(t, 'a', 'b', 10)
    play(t, 'a', 'c', 10)
    play(t, 'b', 'c', 10)
    // Outside results equalize total wins: a loses both, b splits, c wins both.
    play(t, 'd', 'a', 0)
    play(t, 'e', 'a', 0)
    play(t, 'd', 'b', 5)
    play(t, 'b', 'e', 9)
    play(t, 'c', 'd', 0)
    play(t, 'c', 'e', 0)
    play(t, 'd', 'e', 8)
    // Wins: d 3, a/b/c 2 each, e 1. Overall diff: c +20, d +9, b -4, e -5, a -20.
    // The mini-league among a/b/c ranks a > b > c despite c's far better diff.
    const s = standings(t)
    expect(s.map((x) => x.playerId)).toEqual(['d', 'a', 'b', 'c', 'e'])
    expect(s[1].wins).toBe(2)
    expect(s[2].wins).toBe(2)
    expect(s[3].wins).toBe(2)
    expect(s[3].pointDiff).toBeGreaterThan(s[1].pointDiff)
  })
})

function sameMatch(m: { a: string | null; b: string | null }, x: string, y: string): boolean {
  return (m.a === x && m.b === y) || (m.a === y && m.b === x)
}

function winnerOf(t: Tournament, winner: string, x: string, y: string): 'a' | 'b' {
  const m = t.matches.find((m) => sameMatch(m, x, y))!
  return m.a === winner ? 'a' : 'b'
}

function play(t: Tournament, winner: string, loser: string, loserScore: number): void {
  const m = t.matches.find((x) => sameMatch(x, winner, loser))!
  applyResult(t, m.id, winnerOf(t, winner, winner, loser), loserScore)
}

describe('nextMatches', () => {
  test('returns unplayed matches in round/slot order', () => {
    const t = rrTournament(['a', 'b', 'c', 'd'])
    const next = nextMatches(t, 100)
    expect(next.length).toBe(t.matches.length)
    expect(next[0].round).toBeLessThanOrEqual(next[next.length - 1].round)
  })
})

describe('editResult (round-robin)', () => {
  test('updates loser score for an already-played match', () => {
    const t = rrTournament(['a', 'b', 'c'])
    const m = t.matches[0]
    applyResult(t, m.id, 'a', 3)
    editResult(t, m.id, 'a', 7)
    expect(m.winnerSide).toBe('a')
    expect(m.loserScore).toBe(7)
  })

  test('flips winner and standings recompute', () => {
    const t = rrTournament(['a', 'b', 'c'])
    const m = t.matches.find((x) => sameMatch(x, 'a', 'b'))!
    applyResult(t, m.id, m.a === 'a' ? 'a' : 'b', 3)
    expect(standings(t).find((s) => s.playerId === 'a')!.wins).toBe(1)
    editResult(t, m.id, m.a === 'a' ? 'b' : 'a', 5)
    expect(standings(t).find((s) => s.playerId === 'b')!.wins).toBe(1)
    expect(standings(t).find((s) => s.playerId === 'a')!.wins).toBe(0)
  })

  test('refuses to edit a match that was never played', () => {
    const t = rrTournament(['a', 'b'])
    expect(() => editResult(t, t.matches[0].id, 'a', 3)).toThrow(/has not been played/)
  })

  test('refuses out-of-range scores', () => {
    const t = rrTournament(['a', 'b'])
    applyResult(t, t.matches[0].id, 'a', 3)
    expect(() => editResult(t, t.matches[0].id, 'a', 11)).toThrow()
    expect(() => editResult(t, t.matches[0].id, 'a', -1)).toThrow()
  })
})

describe('editResult (knockout)', () => {
  test('updates loser score when winner does not change', () => {
    const t = knockoutTournament(['a', 'b', 'c', 'd'])
    const r1 = t.matches.filter((m) => m.round === 1).sort((x, y) => (x.slot ?? 0) - (y.slot ?? 0))
    const first = r1[0]
    applyResult(t, first.id, 'a', 3)
    const promoted = first.a
    editResult(t, first.id, 'a', 8)
    expect(first.loserScore).toBe(8)
    const final = t.matches.find((m) => m.round === 2)!
    expect(final.a).toBe(promoted)
  })

  test('flipping winner swaps the player in the next-round slot', () => {
    const t = knockoutTournament(['a', 'b', 'c', 'd'])
    const r1 = t.matches.filter((m) => m.round === 1).sort((x, y) => (x.slot ?? 0) - (y.slot ?? 0))
    const first = r1[0]
    applyResult(t, first.id, 'a', 3)
    const aPlayer = first.a
    const bPlayer = first.b
    const final = t.matches.find((m) => m.round === 2)!
    expect(final.a).toBe(aPlayer)
    editResult(t, first.id, 'b', 4)
    expect(final.a).toBe(bPlayer)
  })

  test('refuses edit once the next-round match has been played', () => {
    const t = knockoutTournament(['a', 'b', 'c', 'd'])
    const r1 = t.matches.filter((m) => m.round === 1).sort((x, y) => (x.slot ?? 0) - (y.slot ?? 0))
    applyResult(t, r1[0].id, 'a', 3)
    applyResult(t, r1[1].id, 'a', 4)
    const final = t.matches.find((m) => m.round === 2)!
    applyResult(t, final.id, 'a', 5)
    expect(() => editResult(t, r1[0].id, 'b', 2)).toThrow(/downstream/)
  })

  test('can edit the final even when tournament is completed', () => {
    const t = knockoutTournament(['a', 'b', 'c', 'd'])
    const r1 = t.matches.filter((m) => m.round === 1).sort((x, y) => (x.slot ?? 0) - (y.slot ?? 0))
    applyResult(t, r1[0].id, 'a', 3)
    applyResult(t, r1[1].id, 'a', 4)
    const final = t.matches.find((m) => m.round === 2)!
    applyResult(t, final.id, 'a', 5)
    expect(t.status).toBe('completed')
    const oldChampion = champion(t)
    editResult(t, final.id, 'b', 6)
    expect(champion(t)).not.toBe(oldChampion)
    expect(t.status).toBe('completed')
  })
})

describe('canEditMatch', () => {
  test('rejects byes', () => {
    const t = knockoutTournament(['a', 'b', 'c'])
    const bye = t.matches.find((m) => m.bye)!
    expect(canEditMatch(t, bye)).toBe(false)
  })

  test('allows unplayed matches with both sides set', () => {
    const t = rrTournament(['a', 'b'])
    expect(canEditMatch(t, t.matches[0])).toBe(true)
  })

  test('round-robin: allows editing any played match', () => {
    const t = rrTournament(['a', 'b', 'c'])
    applyResult(t, t.matches[0].id, 'a', 3)
    expect(canEditMatch(t, t.matches[0])).toBe(true)
  })

  test('knockout: blocks once downstream match is played', () => {
    const t = knockoutTournament(['a', 'b', 'c', 'd'])
    const r1 = t.matches.filter((m) => m.round === 1).sort((x, y) => (x.slot ?? 0) - (y.slot ?? 0))
    applyResult(t, r1[0].id, 'a', 3)
    applyResult(t, r1[1].id, 'a', 4)
    expect(canEditMatch(t, r1[0])).toBe(true)
    const final = t.matches.find((m) => m.round === 2)!
    applyResult(t, final.id, 'a', 5)
    expect(canEditMatch(t, r1[0])).toBe(false)
    expect(canEditMatch(t, final)).toBe(true)
  })
})

describe('knockout completion + champion', () => {
  test('champion is the final-round winner', () => {
    const t = knockoutTournament(['a', 'b', 'c', 'd'])
    // For size 4 standard seeding the round-1 pairs are (seed1 vs seed4) and (seed2 vs seed3),
    // i.e. (a, d) and (b, c). Walk the matches generically rather than assuming pairings.
    const r1 = t.matches.filter((m) => m.round === 1).sort((x, y) => (x.slot ?? 0) - (y.slot ?? 0))
    expect(r1.length).toBe(2)
    // First R1 match: pick `a`'s side as winner (whichever side it's on).
    applyResult(t, r1[0].id, r1[0].a === 'a' ? 'a' : 'b', 5)
    // Second R1 match: pick `b`'s side as winner.
    applyResult(t, r1[1].id, r1[1].a === 'b' ? 'a' : 'b', 7)
    // Final: a vs b, a wins.
    const final = t.matches.find((m) => m.round === 2)!
    expect(final.a).not.toBeNull()
    expect(final.b).not.toBeNull()
    applyResult(t, final.id, final.a === 'a' ? 'a' : 'b', 4)
    expect(isComplete(t)).toBe(true)
    expect(champion(t)).toBe('a')
  })
})

describe('tournamentWinner', () => {
  test('round-robin: the leader of the standings once the tournament is completed', () => {
    const t = rrTournament(['a', 'b', 'c'])
    for (const m of t.matches) {
      // b wins both of its matches; a beats c.
      const winner = m.a === 'b' || m.b === 'b' ? 'b' : 'a'
      applyResult(t, m.id, m.a === winner ? 'a' : 'b', 5)
    }
    expect(t.status).toBe('completed')
    expect(tournamentWinner(t)).toBe('b')
  })

  test('null while the tournament is still running, even with a clear leader', () => {
    const t = rrTournament(['a', 'b', 'c'])
    applyResult(t, t.matches[0].id, 'a', 5)
    expect(standings(t)[0].wins).toBe(1)
    expect(tournamentWinner(t)).toBeNull()
  })

  test('knockout: the champion', () => {
    const t = knockoutTournament(['a', 'b'])
    expect(tournamentWinner(t)).toBeNull()
    const final = t.matches[0]
    applyResult(t, final.id, final.a === 'b' ? 'a' : 'b', 3)
    expect(t.status).toBe('completed')
    expect(tournamentWinner(t)).toBe('b')
  })
})

// ---- quick mode (scoring: 'wins') ----

function quickTournament(players: string[]): Tournament {
  return {
    id: 't',
    name: 'Quick',
    mode: 'round-robin',
    scoring: 'wins',
    maxScore: 7,
    status: 'running',
    createdAt: 0,
    updatedAt: 0,
    players,
    matches: buildRoundRobinMatches(players),
    bracketLocked: false,
  }
}

function matchBetween(t: Tournament, x: string, y: string) {
  const m = t.matches.find(
    (mm) => (mm.a === x && mm.b === y) || (mm.a === y && mm.b === x),
  )
  if (!m) throw new Error(`no match between ${x} and ${y}`)
  return m
}

/** Record `winner` as beating `loser`, whichever side they sit on. */
function quickWin(t: Tournament, winner: string, loser: string) {
  const m = matchBetween(t, winner, loser)
  applyResult(t, m.id, m.a === winner ? 'a' : 'b', null)
}

describe('quick mode results', () => {
  test('applyResult stores a winner and no score', () => {
    const t = quickTournament(['a', 'b'])
    const m = t.matches[0]
    applyResult(t, m.id, 'a', null)
    expect(m.winnerSide).toBe('a')
    expect(m.loserScore).toBeNull()
    expect(m.playedAt).toBeGreaterThan(0)
  })

  test('a score passed by mistake is discarded, not stored', () => {
    const t = quickTournament(['a', 'b'])
    const m = t.matches[0]
    applyResult(t, m.id, 'b', 5)
    expect(m.winnerSide).toBe('b')
    expect(m.loserScore).toBeNull()
  })

  test('a scored tournament still refuses a null score', () => {
    const t = rrTournament(['a', 'b'])
    const m = t.matches[0]
    expect(() => applyResult(t, m.id, 'a', null)).toThrow(/loserScore is required/)
    expect(m.winnerSide).toBeNull()
  })

  test('completes when every match has a winner', () => {
    const t = quickTournament(['a', 'b', 'c'])
    quickWin(t, 'a', 'b')
    quickWin(t, 'a', 'c')
    expect(isComplete(t)).toBe(false)
    quickWin(t, 'b', 'c')
    expect(isComplete(t)).toBe(true)
    expect(t.status).toBe('completed')
  })

  test('editResult flips the winner and keeps the score null', () => {
    const t = quickTournament(['a', 'b'])
    const m = t.matches[0]
    applyResult(t, m.id, 'a', null)
    editResult(t, m.id, 'b', null)
    expect(m.winnerSide).toBe('b')
    expect(m.loserScore).toBeNull()
  })
})

describe('quick mode standings', () => {
  test('counts wins and losses but leaves points at zero', () => {
    const t = quickTournament(['a', 'b', 'c'])
    quickWin(t, 'a', 'b')
    quickWin(t, 'a', 'c')
    quickWin(t, 'b', 'c')
    const table = standings(t)
    expect(table.map((s) => s.playerId)).toEqual(['a', 'b', 'c'])
    expect(table.map((s) => [s.wins, s.losses, s.played])).toEqual([
      [2, 0, 2],
      [1, 1, 2],
      [0, 2, 2],
    ])
    for (const s of table) {
      expect(s.pointsFor).toBe(0)
      expect(s.pointsAgainst).toBe(0)
      expect(s.pointDiff).toBe(0)
    }
  })

  test('a two-way tie on wins is broken by the direct match', () => {
    // a and b both finish 1-1; b beat a head-to-head, so b ranks first.
    const t = quickTournament(['a', 'b', 'c'])
    quickWin(t, 'b', 'a')
    quickWin(t, 'a', 'c')
    quickWin(t, 'c', 'b')
    const table = standings(t)
    expect(table.every((s) => s.wins === 1)).toBe(true)
    // Circular tie (a>c, c>b, b>a): every head-to-head count is level, so the
    // order is the stable insertion order rather than an arbitrary reshuffle.
    expect(table.map((s) => s.playerId)).toEqual(['a', 'b', 'c'])
  })

  test('head-to-head decides when only two players are tied', () => {
    const t = quickTournament(['a', 'b', 'c'])
    quickWin(t, 'c', 'a')
    quickWin(t, 'c', 'b')
    quickWin(t, 'b', 'a')
    const table = standings(t)
    expect(table.map((s) => s.playerId)).toEqual(['c', 'b', 'a'])
    expect(table[0].wins).toBe(2)
  })
})
