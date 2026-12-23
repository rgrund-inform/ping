/** One player's year. Room-wide context (ranks, upsets, persona) comes from `yearStats`. */
import type { PlayerId } from '../../types'
import { startOfDay } from '../date'
import { playerHeadToHead, rivalryGap, type HeadToHead } from '../stats'
import { isShutout, winRate, yearRange, yearStats, type PlayerYear } from './matches'
import { GUEST, yearPersonas } from './persona'
import {
  MIN_MATCHES_RATE,
  MIN_MONTH_MATCHES,
  MIN_PAIR_MATCHES,
  PERFECT_DAY_MIN,
  type OpponentRecord,
  type PlayerWrapped,
  type WrappedInput,
} from './types'

interface Tally {
  matches: number
  wins: number
}

// ---- days and months ----

type DayTally = Tally & { day: number }

/** The player's matches and wins per local day. */
function dayTallies(me: PlayerYear): DayTally[] {
  const days = new Map<number, DayTally>()
  for (const m of me.matches) {
    const day = startOfDay(m.playedAt)
    let tally = days.get(day)
    if (!tally) {
      tally = { day, matches: 0, wins: 0 }
      days.set(day, tally)
    }
    tally.matches++
    if (m.winner === me.playerId) tally.wins++
  }
  return [...days.values()]
}

/** The day with the most matches; on a tie the one with more wins, then the later one. */
function busiestDay(days: DayTally[]): DayTally | null {
  const sorted = [...days].sort(
    (a, b) => b.matches - a.matches || b.wins - a.wins || b.day - a.day,
  )
  return sorted[0] ?? null
}

/** Days with at least PERFECT_DAY_MIN matches and no loss. */
function countPerfectDays(days: DayTally[]): number {
  let perfect = 0
  for (const d of days) {
    if (d.matches >= PERFECT_DAY_MIN && d.wins === d.matches) perfect++
  }
  return perfect
}

/** Matches and wins per month, index 0 = January. */
function monthTallies(me: PlayerYear): Tally[] {
  const months: Tally[] = []
  for (let month = 0; month < 12; month++) months.push({ matches: 0, wins: 0 })
  for (const m of me.matches) {
    const tally = months[new Date(m.playedAt).getMonth()]
    tally.matches++
    if (m.winner === me.playerId) tally.wins++
  }
  return months
}

/**
 * The month with the best win rate among those with enough matches; on a tie
 * the one with more matches, then the later one.
 */
function bestMonth(months: Tally[]): (Tally & { month: number }) | null {
  const candidates = months
    .map((tally, month) => ({ month, ...tally }))
    .filter((m) => m.matches >= MIN_MONTH_MATCHES)
    .sort(
      (a, b) =>
        winRate(b.wins, b.matches) - winRate(a.wins, a.matches) ||
        b.matches - a.matches ||
        b.month - a.month,
    )
  return candidates[0] ?? null
}

// ---- points ----

/** Points scored and conceded in the matches that have a scoreline. */
function points(me: PlayerYear): { pointsFor: number; pointsAgainst: number } {
  let pointsFor = 0
  let pointsAgainst = 0
  for (const m of me.matches) {
    if (m.loserScore === null) continue
    const won = m.winner === me.playerId
    pointsFor += won ? m.maxScore : m.loserScore
    pointsAgainst += won ? m.loserScore : m.maxScore
  }
  return { pointsFor, pointsAgainst }
}

function shutouts(me: PlayerYear): { dealt: number; received: number } {
  const out = { dealt: 0, received: 0 }
  for (const m of me.matches) {
    if (!isShutout(m)) continue
    if (m.winner === me.playerId) out.dealt++
    else out.received++
  }
  return out
}

// ---- opponents ----

function opponentRecord(h: HeadToHead | undefined): OpponentRecord | null {
  if (!h) return null
  return {
    opponentId: h.opponentId,
    opponentName: h.opponentName,
    matches: h.matches,
    wins: h.wins,
    losses: h.losses,
  }
}

/** The tie-break of every opponent award: more matches first, then by name. */
function compareOpponents(a: HeadToHead, b: HeadToHead): number {
  return (
    b.matches - a.matches ||
    a.opponentName.localeCompare(b.opponentName) ||
    a.opponentId.localeCompare(b.opponentId)
  )
}

type Opponents = Pick<PlayerWrapped, 'mostPlayed' | 'rival' | 'bestRecord' | 'worstRecord'>

/** `rows` are the player's head-to-head records of the year. */
function opponentAwards(rows: HeadToHead[]): Opponents {
  const mostPlayed = [...rows].sort(compareOpponents)
  // Rival, best and worst record need a head-to-head with some substance.
  const established = rows.filter((h) => h.matches >= MIN_PAIR_MATCHES)
  const closest = [...established].sort(
    (a, b) => rivalryGap(a) - rivalryGap(b) || compareOpponents(a, b),
  )
  const winning = established
    .filter((h) => h.winRate > 0.5)
    .sort((a, b) => b.winRate - a.winRate || compareOpponents(a, b))
  const losing = established
    .filter((h) => h.winRate < 0.5)
    .sort((a, b) => a.winRate - b.winRate || compareOpponents(a, b))
  return {
    mostPlayed: opponentRecord(mostPlayed[0]),
    rival: opponentRecord(closest[0]),
    bestRecord: opponentRecord(winning[0]),
    worstRecord: opponentRecord(losing[0]),
  }
}

// ---- player ----

/** null when the player has no match in the year. */
export function playerWrapped(input: WrappedInput, playerId: PlayerId): PlayerWrapped | null {
  const stats = yearStats(input)
  const me = stats.byId.get(playerId)
  if (!me) return null

  const { from, to } = yearRange(input.year)
  const headToHead = playerHeadToHead(playerId, input.players, input.tournaments, from, to)
  const days = dayTallies(me)
  const months = monthTallies(me)

  const tournamentIds = new Set<string>()
  let seconds = 0
  for (const m of me.matches) {
    tournamentIds.add(m.tournamentId)
    seconds += m.seconds
  }

  return {
    year: input.year,
    playerId,
    name: me.name,
    matches: me.matches.length,
    wins: me.wins,
    losses: me.losses,
    winRate: me.winRate,
    activityRank: stats.players.indexOf(me) + 1,
    activePlayers: stats.players.length,
    matchDays: me.matchDays,
    roomMatchDays: stats.matchDays,
    tournaments: tournamentIds.size,
    seconds,
    ...points(me),
    busiestDay: busiestDay(days),
    byMonth: months,
    bestMonth: bestMonth(months),
    halves: me.matches.length >= MIN_MATCHES_RATE ? me.halves : null,

    ...opponentAwards(headToHead),

    longestStreak: me.longestStreak,
    perfectDays: countPerfectDays(days),
    deciders: me.deciders,
    shutouts: shutouts(me),
    titles: me.titles.won,
    podiums: me.titles.podiums,
    tournamentsRanked: me.titles.entered,
    upsetWin: me.upsetWins[0] ?? null,
    persona: yearPersonas(stats).get(playerId) ?? GUEST,
  }
}
