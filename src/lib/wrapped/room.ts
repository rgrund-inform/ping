/** The year of the whole room: totals, leaderboards, pairings and awards. */
import type { PlayerId } from '../../types'
import { startOfDay } from '../date'
import {
  MIN_STREAK,
  RATE_EPSILON,
  compareByActivity,
  isDecider,
  isShutout,
  nameOf,
  yearStats,
  type PlayerYear,
  type YearStats,
} from './matches'
import {
  MIN_DECIDERS,
  MIN_MATCHES_IMPROVED,
  MIN_MATCHES_RATE,
  MIN_PAIR_MATCHES_CLOSEST,
  type Improvement,
  type PairRecord,
  type RankEntry,
  type RoomWrapped,
  type WrappedInput,
  type WrappedMatch,
} from './types'

/** A player counts as improved from this win-rate gain between the two halves of their year. */
const IMPROVED_MIN_GAIN = 0.05

// ---- totals ----

type Totals = Pick<
  RoomWrapped,
  | 'matches'
  | 'tournaments'
  | 'firstMatchAt'
  | 'lastMatchAt'
  | 'points'
  | 'scoredMatches'
  | 'seconds'
  | 'byMonth'
  | 'byWeekday'
  | 'byHour'
  | 'biggestDay'
  | 'deciders'
  | 'shutouts'
>

/** The day with the most matches; the later day on a tie. */
function biggestDay(matches: WrappedMatch[]): { day: number; matches: number } | null {
  const perDay = new Map<number, number>()
  for (const m of matches) {
    const day = startOfDay(m.playedAt)
    perDay.set(day, (perDay.get(day) ?? 0) + 1)
  }
  let best: { day: number; matches: number } | null = null
  for (const [day, count] of perDay) {
    const isBetter =
      best === null || count > best.matches || (count === best.matches && day > best.day)
    if (isBetter) best = { day, matches: count }
  }
  return best
}

/** `matches` is chronological. */
function totals(matches: WrappedMatch[]): Totals {
  const out: Totals = {
    matches: matches.length,
    tournaments: 0,
    firstMatchAt: matches.length > 0 ? matches[0].playedAt : null,
    lastMatchAt: matches.length > 0 ? matches[matches.length - 1].playedAt : null,
    points: 0,
    scoredMatches: 0,
    seconds: 0,
    byMonth: new Array<number>(12).fill(0),
    byWeekday: new Array<number>(7).fill(0),
    byHour: new Array<number>(24).fill(0),
    biggestDay: biggestDay(matches),
    deciders: 0,
    shutouts: 0,
  }
  const tournamentIds = new Set<string>()
  for (const m of matches) {
    tournamentIds.add(m.tournamentId)
    out.seconds += m.seconds
    const date = new Date(m.playedAt)
    out.byMonth[date.getMonth()]++
    out.byWeekday[date.getDay()]++
    out.byHour[date.getHours()]++
    if (m.loserScore !== null) {
      out.scoredMatches++
      out.points += m.maxScore + m.loserScore
    }
    if (isDecider(m)) out.deciders++
    if (isShutout(m)) out.shutouts++
  }
  out.tournaments = tournamentIds.size
  return out
}

// ---- leaderboards ----

/** A leaderboard over `players`: highest `value` first, ties by activity then name. */
function leaderboard(
  players: PlayerYear[],
  value: (p: PlayerYear) => number,
  of?: (p: PlayerYear) => number,
): RankEntry[] {
  const sorted = [...players].sort((a, b) => value(b) - value(a) || compareByActivity(a, b))
  return sorted.map((p) => {
    const entry: RankEntry = { playerId: p.playerId, name: p.name, value: value(p) }
    if (of) entry.of = of(p)
    return entry
  })
}

function decidersPlayed(p: PlayerYear): number {
  return p.deciders.wins + p.deciders.losses
}

/** Best share of deciders won first; more deciders on a tie. */
function clutchBoard(players: PlayerYear[]): RankEntry[] {
  const rate = (p: PlayerYear) => p.deciders.wins / decidersPlayed(p)
  return players
    .filter((p) => decidersPlayed(p) >= MIN_DECIDERS)
    .sort(
      (a, b) =>
        rate(b) - rate(a) || decidersPlayed(b) - decidersPlayed(a) || compareByActivity(a, b),
    )
    .map((p) => ({
      playerId: p.playerId,
      name: p.name,
      value: p.deciders.wins,
      of: decidersPlayed(p),
    }))
}

/**
 * Most titles first. A title counts for the year its tournament finished in,
 * so a winner does not need a match in the year to be listed.
 */
function titleBoard(stats: YearStats, input: WrappedInput): RankEntry[] {
  const matchesOf = (id: PlayerId) => stats.byId.get(id)?.matches.length ?? 0
  const entries: RankEntry[] = []
  for (const [playerId, record] of stats.titles) {
    if (record.won === 0) continue
    entries.push({
      playerId,
      name: nameOf(input.players, playerId),
      value: record.won,
      of: record.entered,
    })
  }
  return entries.sort(
    (a, b) =>
      b.value - a.value ||
      matchesOf(b.playerId) - matchesOf(a.playerId) ||
      a.name.localeCompare(b.name) ||
      a.playerId.localeCompare(b.playerId),
  )
}

/** Players who won clearly more in the second half of their year; biggest gain first. */
function improvedPlayers(players: PlayerYear[]): Improvement[] {
  const gain = (p: PlayerYear) => p.halves.after - p.halves.before
  return players
    .filter((p) => p.matches.length >= MIN_MATCHES_IMPROVED)
    .filter((p) => gain(p) >= IMPROVED_MIN_GAIN - RATE_EPSILON)
    .sort((a, b) => gain(b) - gain(a) || compareByActivity(a, b))
    .map((p) => ({
      playerId: p.playerId,
      name: p.name,
      before: p.halves.before,
      after: p.halves.after,
    }))
}

// ---- pairings ----

/** Puts the player with more wins first; by name when they are level. */
function leaderFirst(pair: PairRecord): PairRecord {
  const bLeads =
    pair.bWins > pair.aWins ||
    (pair.bWins === pair.aWins && pair.bName.localeCompare(pair.aName) < 0)
  if (!bLeads) return pair
  return {
    a: pair.b,
    aName: pair.bName,
    b: pair.a,
    bName: pair.aName,
    aWins: pair.bWins,
    bWins: pair.aWins,
    matches: pair.matches,
  }
}

/** The record of every two players who met in the year. */
function pairRecords(stats: YearStats): PairRecord[] {
  const pairs = new Map<string, PairRecord>()
  for (const m of stats.matches) {
    // Whoever has the smaller id is `a` while counting, so both directions share one record.
    const a = m.winner < m.loser ? m.winner : m.loser
    const b = m.winner < m.loser ? m.loser : m.winner
    const key = `${a}|${b}`
    let pair = pairs.get(key)
    if (!pair) {
      pair = {
        a,
        aName: stats.byId.get(a)?.name ?? '?',
        b,
        bName: stats.byId.get(b)?.name ?? '?',
        aWins: 0,
        bWins: 0,
        matches: 0,
      }
      pairs.set(key, pair)
    }
    pair.matches++
    if (m.winner === a) pair.aWins++
    else pair.bWins++
  }
  return [...pairs.values()].map(leaderFirst)
}

/** 0 = dead even, 1 = one player won everything. */
function imbalance(pair: PairRecord): number {
  return Math.abs(pair.aWins - pair.bWins) / pair.matches
}

function compareNames(x: PairRecord, y: PairRecord): number {
  return x.aName.localeCompare(y.aName) || x.bName.localeCompare(y.bName)
}

/** The two players who met most often; the more even pairing on a tie. */
function topPairing(pairs: PairRecord[]): PairRecord | null {
  const sorted = [...pairs].sort(
    (x, y) => y.matches - x.matches || imbalance(x) - imbalance(y) || compareNames(x, y),
  )
  return sorted[0] ?? null
}

/** The most even pairing with enough matches; the one with more matches on a tie. */
function closestPairing(pairs: PairRecord[]): PairRecord | null {
  const sorted = pairs
    .filter((pair) => pair.matches >= MIN_PAIR_MATCHES_CLOSEST)
    .sort((x, y) => imbalance(x) - imbalance(y) || y.matches - x.matches || compareNames(x, y))
  return sorted[0] ?? null
}

// ---- room ----

export function roomWrapped(input: WrappedInput): RoomWrapped {
  const stats = yearStats(input)
  const players = stats.players
  const regulars = players.filter((p) => p.matches.length >= MIN_MATCHES_RATE)
  const onAStreak = players.filter((p) => (p.longestStreak?.n ?? 0) >= MIN_STREAK)
  const pairs = pairRecords(stats)

  return {
    year: input.year,
    ...totals(stats.matches),
    players: players.length,
    matchDays: stats.matchDays,

    roster: leaderboard(
      players,
      (p) => p.matches.length,
      (p) => p.matchDays,
    ),
    titles: titleBoard(stats, input),
    winRate: leaderboard(
      regulars,
      (p) => p.winRate,
      (p) => p.matches.length,
    ),
    streaks: leaderboard(onAStreak, (p) => p.longestStreak?.n ?? 0),

    topPairing: topPairing(pairs),
    closestPairing: closestPairing(pairs),
    clutch: clutchBoard(players),
    upset: stats.upsets[0] ?? null,
    improved: improvedPlayers(players),
  }
}
