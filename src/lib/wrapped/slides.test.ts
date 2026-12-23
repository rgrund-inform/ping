import { describe, expect, test } from 'bun:test'
import { PERSONA_TITLES, playerShareText, playerSlides, roomShareText, roomSlides } from './slides'
import type { PlayerWrapped, RoomWrapped, Slide, Upset } from './types'

const at = (month: number, day: number, hour = 13) => new Date(2026, month, day, hour).getTime()

const upset: Upset = {
  match: {
    winnerId: 'c',
    winnerName: 'Cleo',
    loserId: 'a',
    loserName: 'Alex',
    maxScore: 7,
    loserScore: 5,
    playedAt: at(9, 14),
    tournamentName: 'Lunch cup',
  },
  winnerRate: 0.28,
  loserRate: 0.84,
}

function months(values: Record<number, number>): number[] {
  const out = new Array<number>(12).fill(0)
  for (const [m, n] of Object.entries(values)) out[Number(m)] = n
  return out
}

/** A lively room: every slide has data. */
function fullRoom(): RoomWrapped {
  const byWeekday = [0, 6, 285, 405, 245, 30, 0]
  const byHour = new Array<number>(24).fill(0)
  byHour[13] = 635
  return {
    year: 2026,
    matches: 971,
    tournaments: 124,
    players: 3,
    matchDays: 58,
    firstMatchAt: at(4, 13),
    lastMatchAt: at(11, 18),
    points: 8691,
    scoredMatches: 827,
    seconds: 110_000,
    byMonth: months({ 4: 57, 5: 104, 9: 244, 11: 95 }),
    byWeekday,
    byHour,
    biggestDay: { day: at(9, 29, 0), matches: 45 },
    roster: [
      { playerId: 'a', name: 'Alex', value: 334, of: 49 },
      { playerId: 'b', name: 'Bo', value: 304, of: 46 },
      { playerId: 'c', name: 'Cleo', value: 9, of: 2 },
    ],
    titles: [{ playerId: 'a', name: 'Alex', value: 41, of: 60 }],
    winRate: [
      { playerId: 'a', name: 'Alex', value: 0.84, of: 334 },
      { playerId: 'b', name: 'Bo', value: 0.42, of: 304 },
    ],
    streaks: [{ playerId: 'a', name: 'Alex', value: 28 }],
    topPairing: { a: 'a', aName: 'Alex', b: 'b', bName: 'Bo', aWins: 52, bWins: 31, matches: 83 },
    closestPairing: { a: 'b', aName: 'Bo', b: 'c', bName: 'Cleo', aWins: 11, bWins: 10, matches: 21 },
    deciders: 154,
    clutch: [{ playerId: 'b', name: 'Bo', value: 10, of: 14 }],
    shutouts: 51,
    upset,
    improved: [{ playerId: 'b', name: 'Bo', before: 0.22, after: 0.38 }],
  }
}

/** A room with a handful of matches and nothing that passes a threshold. */
function thinRoom(): RoomWrapped {
  return {
    ...fullRoom(),
    matches: 3,
    tournaments: 1,
    matchDays: 1,
    points: 0,
    scoredMatches: 0,
    byMonth: months({ 4: 3 }),
    biggestDay: { day: at(4, 13, 0), matches: 3 },
    titles: [],
    winRate: [],
    streaks: [],
    topPairing: { a: 'a', aName: 'Alex', b: 'b', bName: 'Bo', aWins: 2, bWins: 1, matches: 3 },
    closestPairing: null,
    deciders: 0,
    clutch: [],
    shutouts: 0,
    upset: null,
    improved: [],
  }
}

function fullPlayer(): PlayerWrapped {
  const byMonth = Array.from({ length: 12 }, () => ({ matches: 0, wins: 0 }))
  byMonth[4] = { matches: 20, wins: 8 }
  byMonth[9] = { matches: 40, wins: 30 }
  return {
    year: 2026,
    playerId: 'b',
    name: 'Bo',
    matches: 304,
    wins: 143,
    losses: 161,
    winRate: 143 / 304,
    activityRank: 2,
    activePlayers: 19,
    matchDays: 46,
    roomMatchDays: 58,
    tournaments: 93,
    seconds: 38_880,
    pointsFor: 1500,
    pointsAgainst: 1600,
    busiestDay: { day: at(9, 29, 0), matches: 15, wins: 9 },
    byMonth,
    bestMonth: { month: 9, matches: 40, wins: 30 },
    halves: { before: 0.44, after: 0.5 },
    mostPlayed: { opponentId: 'a', opponentName: 'Alex', matches: 83, wins: 31, losses: 52 },
    rival: { opponentId: 'c', opponentName: 'Cleo', matches: 21, wins: 11, losses: 10 },
    bestRecord: { opponentId: 'd', opponentName: 'Dana', matches: 6, wins: 6, losses: 0 },
    worstRecord: { opponentId: 'e', opponentName: 'Eli', matches: 41, wins: 6, losses: 35 },
    longestStreak: { n: 6, from: at(9, 7), to: at(9, 13) },
    perfectDays: 1,
    deciders: { wins: 26, losses: 32 },
    shutouts: { dealt: 7, received: 3 },
    titles: 13,
    podiums: 50,
    tournamentsRanked: 85,
    upsetWin: { ...upset, match: { ...upset.match, winnerId: 'b', winnerName: 'Bo' } },
    persona: { key: 'regular', rank: 2, of: 12 },
  }
}

/** Someone who dropped by for two matches. */
function guest(): PlayerWrapped {
  const byMonth = Array.from({ length: 12 }, () => ({ matches: 0, wins: 0 }))
  byMonth[6] = { matches: 2, wins: 1 }
  return {
    ...fullPlayer(),
    playerId: 'g',
    name: 'Gus',
    matches: 2,
    wins: 1,
    losses: 1,
    winRate: 0.5,
    activityRank: 19,
    matchDays: 1,
    tournaments: 1,
    busiestDay: { day: at(6, 1, 0), matches: 2, wins: 1 },
    byMonth,
    bestMonth: null,
    halves: null,
    mostPlayed: { opponentId: 'a', opponentName: 'Alex', matches: 1, wins: 0, losses: 1 },
    rival: null,
    bestRecord: null,
    worstRecord: null,
    longestStreak: { n: 1, from: at(6, 1), to: at(6, 1) },
    perfectDays: 0,
    deciders: { wins: 0, losses: 1 },
    shutouts: { dealt: 0, received: 0 },
    titles: 0,
    podiums: 0,
    tournamentsRanked: 0,
    upsetWin: null,
    persona: { key: 'guest', rank: null, of: null },
  }
}

const ids = (slides: Slide[]) => slides.map((s) => s.id)
const byId = (slides: Slide[], id: string) => slides.find((s) => s.id === id)

function expectUniqueIds(slides: Slide[]) {
  expect(new Set(ids(slides)).size).toBe(slides.length)
}

describe('roomSlides', () => {
  test('tells the whole story for a lively room and ends with the name grid', () => {
    const slides = roomSlides(fullRoom())
    expect(ids(slides)).toEqual([
      'cover',
      'numbers',
      'effort',
      'months',
      'weekdays',
      'biggest-day',
      'most-active',
      'titles',
      'win-rate',
      'streaks',
      'top-pairing',
      'closest-pairing',
      'drama',
      'upset',
      'improved',
      'picker',
    ])
    expectUniqueIds(slides)
  })

  test('the name grid lists everyone, most active first', () => {
    const picker = byId(roomSlides(fullRoom()), 'picker')
    if (picker?.kind !== 'picker') throw new Error('no picker')
    expect(picker.players.map((p) => p.name)).toEqual(['Alex', 'Bo', 'Cleo'])
    expect(picker.players[0].detail).toBe('334 matches')
  })

  test('month bars span only the months that saw play and mark the peak', () => {
    const slide = byId(roomSlides(fullRoom()), 'months')
    if (slide?.kind !== 'bars') throw new Error('no months slide')
    expect(slide.bars.map((b) => b.label)).toEqual(['May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'])
    expect(slide.bars.filter((b) => b.highlight).map((b) => b.label)).toEqual(['Oct'])
    expect(slide.headline).toBe('October was peak season')
  })

  test('weekday bars run Monday to Friday when nobody played at the weekend', () => {
    const slide = byId(roomSlides(fullRoom()), 'weekdays')
    if (slide?.kind !== 'bars') throw new Error('no weekdays slide')
    expect(slide.bars.map((b) => b.label)).toEqual(['Mon', 'Tue', 'Wed', 'Thu', 'Fri'])
    expect(slide.headline).toBe('Wednesdays are for table tennis')
  })

  test('ranking bars are relative to the leader', () => {
    const slide = byId(roomSlides(fullRoom()), 'win-rate')
    if (slide?.kind !== 'ranking') throw new Error('no win-rate slide')
    expect(slide.rows.map((r) => r.value)).toEqual(['84%', '42%'])
    expect(slide.rows[0].share).toBe(1)
    expect(slide.rows[1].share).toBeCloseTo(0.5)
  })

  test('folds the closest rivalry into the top pairing when they are the same pair', () => {
    const room = fullRoom()
    room.closestPairing = room.topPairing
    const slides = roomSlides(room)
    expect(ids(slides)).not.toContain('closest-pairing')
    const top = byId(slides, 'top-pairing')
    if (top?.kind !== 'versus') throw new Error('no pairing slide')
    expect(top.text).toContain('closest rivalry')
  })

  test('leaves out every slide without data in a thin room', () => {
    const slides = roomSlides(thinRoom())
    expect(ids(slides)).toEqual(['cover', 'numbers', 'effort', 'months', 'weekdays', 'most-active', 'picker'])
    const effort = byId(slides, 'effort')
    if (effort?.kind !== 'numbers') throw new Error('no effort slide')
    // No scoreline anywhere: only the time estimate is left.
    expect(effort.items).toHaveLength(1)
  })

  test('an empty year has no story', () => {
    expect(roomSlides({ ...thinRoom(), matches: 0 })).toEqual([])
  })
})

describe('playerSlides', () => {
  test('tells the whole story for a regular and ends with the summary card', () => {
    const slides = playerSlides(fullPlayer())
    expect(ids(slides)).toEqual([
      'cover',
      'record',
      'presence',
      'form',
      'most-played',
      'rival',
      'best-record',
      'worst-record',
      'streak',
      'drama',
      'titles',
      'upset',
      'persona',
      'summary',
    ])
    expectUniqueIds(slides)
  })

  test('the persona slide names the persona and its standing', () => {
    const persona = byId(playerSlides(fullPlayer()), 'persona')
    if (persona?.kind !== 'statement') throw new Error('no persona slide')
    expect(persona.big).toBe('The Regular')
    expect(persona.text).toBe('You showed up on 46 of 58 match days. #2 of 12 regulars.')
  })

  test('every persona has a title and a reason', () => {
    for (const key of Object.keys(PERSONA_TITLES) as (keyof typeof PERSONA_TITLES)[]) {
      const p = fullPlayer()
      p.persona = key === 'guest' ? { key, rank: null, of: null } : { key, rank: 1, of: 12 }
      const persona = byId(playerSlides(p), 'persona')
      if (persona?.kind !== 'statement') throw new Error('no persona slide')
      expect(persona.big).toBe(PERSONA_TITLES[key])
      expect(persona.text?.length).toBeGreaterThan(10)
    }
  })

  test('a rival who is also the most-played opponent gets one slide, not two', () => {
    const p = fullPlayer()
    p.rival = p.mostPlayed
    const slides = playerSlides(p)
    expect(ids(slides)).not.toContain('rival')
    const most = byId(slides, 'most-played')
    if (most?.kind !== 'versus') throw new Error('no most-played slide')
    expect(most.left).toEqual({ name: 'Bo', score: '31' })
    expect(most.right).toEqual({ name: 'Alex', score: '52' })
    expect(most.text).toContain('nobody is closer')
  })

  test('a record against the most-played opponent is not shown twice', () => {
    const p = fullPlayer()
    p.worstRecord = p.mostPlayed
    expect(ids(playerSlides(p))).not.toContain('worst-record')
    p.worstRecord = null
    p.bestRecord = p.mostPlayed
    expect(ids(playerSlides(p))).not.toContain('best-record')
  })

  test('silverware shows podiums alone when there is no title, and nothing without a podium', () => {
    const p = fullPlayer()
    p.titles = 0
    const slide = byId(playerSlides(p), 'titles')
    if (slide?.kind !== 'numbers') throw new Error('no titles slide')
    expect(slide.items.map((i) => i.label)).toEqual(['podiums'])
    p.podiums = 0
    expect(ids(playerSlides(p))).not.toContain('titles')
  })

  test('time at the table is in minutes below an hour', () => {
    const p = guest()
    p.seconds = 1200
    const presence = byId(playerSlides(p), 'presence')
    if (presence?.kind !== 'numbers') throw new Error('no presence slide')
    expect(presence.items[2]).toEqual({ value: 20, label: 'at the table', prefix: '≈ ', suffix: ' min' })
  })

  test('a guest gets a short story', () => {
    const slides = playerSlides(guest())
    expect(ids(slides)).toEqual(['cover', 'record', 'presence', 'persona', 'summary'])
    const summary = byId(slides, 'summary')
    if (summary?.kind !== 'summary') throw new Error('no summary')
    expect(summary.badge).toBe('The Guest Star')
    expect(summary.actions.map((a) => a.id)).toEqual(['share', 'pick', 'replay'])
  })

  test('the summary card stays within eight stats', () => {
    const summary = byId(playerSlides(fullPlayer()), 'summary')
    if (summary?.kind !== 'summary') throw new Error('no summary')
    expect(summary.stats.length).toBeLessThanOrEqual(8)
    expect(summary.stats.find((s) => s.label === 'W–L')?.value).toBe('143–161')
  })
})

describe('share texts', () => {
  test('room text carries the headline numbers', () => {
    expect(roomShareText(fullRoom(), true)).toBe(
      '🏓 Ping Wrapped 2026\n971 matches · 124 tournaments · 3 players\nFind your own story:',
    )
    // Without a link there is nothing to point at.
    expect(roomShareText(fullRoom(), false)).toBe(
      '🏓 Ping Wrapped 2026\n971 matches · 124 tournaments · 3 players',
    )
  })

  test('player text carries record and persona', () => {
    expect(playerShareText(fullPlayer(), true)).toBe(
      "🏓 Bo's Ping Wrapped 2026: The Regular\n304 matches · 143–161 · 47% won\nFind your own story:",
    )
    expect(playerShareText(fullPlayer(), false)).toBe(
      "🏓 Bo's Ping Wrapped 2026: The Regular\n304 matches · 143–161 · 47% won",
    )
  })
})
