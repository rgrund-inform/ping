/**
 * The base layer of Ping Wrapped: the matches of one calendar year and the
 * aggregates over them that the room story and every player story share
 * (`yearStats`). `room.ts` and `player.ts` only read from there.
 */
import type { Match, Player, PlayerId, Tournament } from '../../types'
import { startOfDay } from '../date'
import { champion, standings, tournamentWinner } from '../scoring'
import {
  MIN_MATCHES_RATE,
  TITLE_MIN_PLAYERS,
  UPSET_MIN_GAP,
  type MatchRef,
  type Upset,
  type WrappedInput,
  type WrappedMatch,
} from './types'

/** A gap between two results outside this range is not a match duration (bulk entry, a break). */
const MIN_TRUSTED_SECONDS = 20
const MAX_TRUSTED_SECONDS = 600
/** Duration of a match when no gap in the whole history can be trusted. */
const FALLBACK_SECONDS = 120

/** A run of wins has to be at least this long to be listed as a streak. */
export const MIN_STREAK = 3

/**
 * Slack when a difference of two win rates is compared with a threshold:
 * 0.7 − 0.5 is slightly below 0.2 in floating point.
 */
export const RATE_EPSILON = 1e-9

// ---- matches of a year ----

/** The local-time bounds of a calendar year: [Jan 1 00:00, next Jan 1 00:00). */
export function yearRange(year: number): { from: number; to: number } {
  return {
    from: new Date(year, 0, 1).getTime(),
    to: new Date(year + 1, 0, 1).getTime(),
  }
}

type PlayedMatch = Match & { a: PlayerId; b: PlayerId; winnerSide: 'a' | 'b' }

/** A played, non-bye match with both players known (the same filter `stats.ts` uses). */
function isPlayed(m: Match): m is PlayedMatch {
  return !m.bye && m.winnerSide !== null && m.a !== null && m.b !== null
}

function isTrusted(seconds: number | null): seconds is number {
  return seconds !== null && seconds >= MIN_TRUSTED_SECONDS && seconds <= MAX_TRUSTED_SECONDS
}

function median(values: number[]): number {
  const sorted = [...values].sort((a, b) => a - b)
  const middle = Math.floor(sorted.length / 2)
  if (sorted.length % 2 === 1) return sorted[middle]
  return (sorted[middle - 1] + sorted[middle]) / 2
}

/**
 * Seconds from the previous result of the same tournament (for the first
 * result: from the start) to each played match; null without a timestamp.
 */
function resultGaps(t: Tournament): Map<string, number | null> {
  const gaps = new Map<string, number | null>()
  const timed: { id: string; playedAt: number }[] = []
  for (const m of t.matches) {
    if (!isPlayed(m)) continue
    gaps.set(m.id, null)
    if (m.playedAt !== undefined) timed.push({ id: m.id, playedAt: m.playedAt })
  }
  timed.sort((x, y) => x.playedAt - y.playedAt)
  let previous = t.startedAt ?? t.createdAt
  for (const m of timed) {
    gaps.set(m.id, (m.playedAt - previous) / 1000)
    previous = m.playedAt
  }
  return gaps
}

/**
 * Estimated time at the table per played match, in whole seconds. A match
 * lasts as long as the gap to the previous result of its tournament; gaps
 * that cannot be a match duration (bulk entry, breaks, missing timestamps)
 * are replaced by the median of the believable ones across the given tournaments.
 */
export function estimateDurations(tournaments: Tournament[]): Map<string, number> {
  const gaps = new Map<string, number | null>()
  for (const t of tournaments) {
    for (const [id, seconds] of resultGaps(t)) gaps.set(id, seconds)
  }
  const trusted = [...gaps.values()].filter(isTrusted)
  const typical = trusted.length > 0 ? median(trusted) : FALLBACK_SECONDS

  const durations = new Map<string, number>()
  for (const [id, seconds] of gaps) {
    durations.set(id, Math.round(isTrusted(seconds) ? seconds : typical))
  }
  return durations
}

/** When a played match counts as played: its own stamp, else its tournament's start. */
function playedAtOf(t: Tournament, m: Match): number {
  return m.playedAt ?? t.startedAt ?? t.createdAt
}

/** The tournaments with at least one played match in [from, to). */
function tournamentsPlayedIn(tournaments: Tournament[], from: number, to: number): Tournament[] {
  const out: Tournament[] = []
  for (const t of tournaments) {
    for (const m of t.matches) {
      if (!isPlayed(m)) continue
      const playedAt = playedAtOf(t, m)
      if (playedAt >= from && playedAt < to) {
        out.push(t)
        break
      }
    }
  }
  return out
}

/**
 * All played matches of the year, oldest first.
 *
 * Durations are estimated over the complete tournaments of the year, so a
 * match right after New Year still knows the result before it. Tournaments
 * without a match in the year take no part: the story must show the same
 * numbers on a member's device, which holds every year, and through a
 * read-only link, which only gets the year's tournaments.
 */
export function wrappedMatches(input: WrappedInput): WrappedMatch[] {
  const { from, to } = yearRange(input.year)
  const tournaments = tournamentsPlayedIn(input.tournaments, from, to)
  const durations = estimateDurations(tournaments)
  const out: WrappedMatch[] = []
  for (const t of tournaments) {
    for (const m of t.matches) {
      if (!isPlayed(m)) continue
      const playedAt = playedAtOf(t, m)
      if (playedAt < from || playedAt >= to) continue
      out.push({
        id: m.id,
        tournamentId: t.id,
        tournamentName: t.name,
        winner: m.winnerSide === 'a' ? m.a : m.b,
        loser: m.winnerSide === 'a' ? m.b : m.a,
        loserScore: m.loserScore,
        maxScore: t.maxScore,
        playedAt,
        seconds: durations.get(m.id) ?? FALLBACK_SECONDS,
      })
    }
  }
  return out.sort((x, y) => x.playedAt - y.playedAt)
}

// ---- small helpers ----

export function nameOf(players: Record<PlayerId, Player>, id: PlayerId): string {
  return players[id]?.name ?? '?'
}

export function winRate(wins: number, matches: number): number {
  return matches === 0 ? 0 : wins / matches
}

/** The loser was one point short. Win-only results have no scoreline and never count. */
export function isDecider(m: WrappedMatch): boolean {
  return m.loserScore !== null && m.loserScore === m.maxScore - 1
}

/** Won to nil. */
export function isShutout(m: WrappedMatch): boolean {
  return m.loserScore === 0
}

export function matchRef(m: WrappedMatch, players: Record<PlayerId, Player>): MatchRef {
  return {
    winnerId: m.winner,
    winnerName: nameOf(players, m.winner),
    loserId: m.loser,
    loserName: nameOf(players, m.loser),
    maxScore: m.maxScore,
    loserScore: m.loserScore,
    playedAt: m.playedAt,
    tournamentName: m.tournamentName,
  }
}

/** Number of distinct local days the matches were played on. */
export function countMatchDays(matches: WrappedMatch[]): number {
  const days = new Set<number>()
  for (const m of matches) days.add(startOfDay(m.playedAt))
  return days.size
}

// ---- shared aggregates of a year ----

export interface WinStreak {
  n: number
  /** `playedAt` of the first and the last win of the run. */
  from: number
  to: number
}

/** Results in the tournaments that count for titles (completed, TITLE_MIN_PLAYERS or more). */
export interface TitleRecord {
  won: number
  /** Top-3 finishes including wins; in a knockout only the champion. */
  podiums: number
  /** Such tournaments the player was on the roster of. */
  entered: number
}

const NO_TITLES: TitleRecord = { won: 0, podiums: 0, entered: 0 }

/** One player's year, as far as leaderboards, personas and upsets need it. */
export interface PlayerYear {
  playerId: PlayerId
  name: string
  /** The player's matches of the year, oldest first. */
  matches: WrappedMatch[]
  wins: number
  losses: number
  winRate: number
  matchDays: number
  /** Matches with a scoreline. */
  scoredMatches: number
  /** One-point finishes the player won / lost. */
  deciders: { wins: number; losses: number }
  /** null without a win. */
  longestStreak: WinStreak | null
  /** Win rate in the first floor(n/2) and in the remaining matches. */
  halves: { before: number; after: number }
  titles: TitleRecord
  /** The player's wins that count as upsets, biggest win-rate gap first. */
  upsetWins: Upset[]
}

/** Everything the room story and the player stories share about one year. */
export interface YearStats {
  year: number
  /** Oldest first. */
  matches: WrappedMatch[]
  /** Everyone with a match in the year in roster order: most matches first, then by name. */
  players: PlayerYear[]
  byId: Map<PlayerId, PlayerYear>
  matchDays: number
  /**
   * Everyone on the roster of a title tournament, including players without
   * a match in the year.
   */
  titles: Map<PlayerId, TitleRecord>
  /** All upsets of the year, biggest win-rate gap first. */
  upsets: Upset[]
}

/** The tie-break of every leaderboard: more matches first, then by name. */
export function compareByActivity(a: PlayerYear, b: PlayerYear): number {
  return (
    b.matches.length - a.matches.length ||
    a.name.localeCompare(b.name) ||
    a.playerId.localeCompare(b.playerId)
  )
}

/** Longest run of consecutive wins in a chronological match list; the earliest one on a tie. */
export function longestWinStreak(matches: WrappedMatch[], playerId: PlayerId): WinStreak | null {
  let best: WinStreak | null = null
  // The run of wins that ends at the current match.
  let runLength = 0
  let runStart = 0
  for (const m of matches) {
    if (m.winner !== playerId) {
      runLength = 0
      continue
    }
    if (runLength === 0) runStart = m.playedAt
    runLength++
    if (best === null || runLength > best.n) {
      best = { n: runLength, from: runStart, to: m.playedAt }
    }
  }
  return best
}

function countWins(matches: WrappedMatch[], playerId: PlayerId): number {
  let wins = 0
  for (const m of matches) {
    if (m.winner === playerId) wins++
  }
  return wins
}

/** Win rate in the first floor(n/2) and in the remaining matches of a chronological list. */
export function halfRates(
  matches: WrappedMatch[],
  playerId: PlayerId,
): { before: number; after: number } {
  const split = Math.floor(matches.length / 2)
  const first = matches.slice(0, split)
  const second = matches.slice(split)
  return {
    before: winRate(countWins(first, playerId), first.length),
    after: winRate(countWins(second, playerId), second.length),
  }
}

/** When a tournament was decided: `completedAt`, else its last recorded result. */
function finishedAt(t: Tournament): number {
  if (t.completedAt !== undefined) return t.completedAt
  let last: number | undefined
  for (const m of t.matches) {
    if (m.playedAt === undefined) continue
    if (last === undefined || m.playedAt > last) last = m.playedAt
  }
  return last ?? t.startedAt ?? t.createdAt
}

/**
 * Podium places of a field: the top three, but never more than the top half,
 * so finishing third of three (or four) is not a podium.
 */
function podiumPlaces(players: number): number {
  return Math.min(3, Math.floor(players / 2))
}

function podiumOf(t: Tournament): PlayerId[] {
  if (t.mode === 'knockout') {
    const winner = champion(t)
    return winner === null ? [] : [winner]
  }
  return standings(t)
    .slice(0, podiumPlaces(t.players.length))
    .map((s) => s.playerId)
}

/** Title records over the completed tournaments with enough players that finished in the year. */
function titleRecords(tournaments: Tournament[], year: number): Map<PlayerId, TitleRecord> {
  const { from, to } = yearRange(year)
  const records = new Map<PlayerId, TitleRecord>()
  for (const t of tournaments) {
    if (t.status !== 'completed') continue
    if (t.players.length < TITLE_MIN_PLAYERS) continue
    const finished = finishedAt(t)
    if (finished < from || finished >= to) continue

    const winner = tournamentWinner(t)
    const podium = podiumOf(t)
    for (const id of t.players) {
      let record = records.get(id)
      if (!record) {
        record = { won: 0, podiums: 0, entered: 0 }
        records.set(id, record)
      }
      record.entered++
      if (id === winner) record.won++
      if (podium.includes(id)) record.podiums++
    }
  }
  return records
}

function playerYear(
  playerId: PlayerId,
  name: string,
  matches: WrappedMatch[],
  titles: TitleRecord,
): PlayerYear {
  const wins = countWins(matches, playerId)
  const deciders = { wins: 0, losses: 0 }
  let scoredMatches = 0
  for (const m of matches) {
    if (m.loserScore !== null) scoredMatches++
    if (!isDecider(m)) continue
    if (m.winner === playerId) deciders.wins++
    else deciders.losses++
  }
  return {
    playerId,
    name,
    matches,
    wins,
    losses: matches.length - wins,
    winRate: winRate(wins, matches.length),
    matchDays: countMatchDays(matches),
    scoredMatches,
    deciders,
    longestStreak: longestWinStreak(matches, playerId),
    halves: halfRates(matches, playerId),
    titles,
    upsetWins: [],
  }
}

export function upsetGap(u: Upset): number {
  return u.loserRate - u.winnerRate
}

/**
 * Wins against an opponent whose season win rate is at least UPSET_MIN_GAP
 * higher, both players being regulars. Biggest gap first, then the later match.
 */
function findUpsets(
  matches: WrappedMatch[],
  byId: Map<PlayerId, PlayerYear>,
  players: Record<PlayerId, Player>,
): Upset[] {
  const upsets: Upset[] = []
  for (const m of matches) {
    const winner = byId.get(m.winner)
    const loser = byId.get(m.loser)
    if (!winner || !loser) continue
    if (winner.matches.length < MIN_MATCHES_RATE) continue
    if (loser.matches.length < MIN_MATCHES_RATE) continue
    if (loser.winRate - winner.winRate < UPSET_MIN_GAP - RATE_EPSILON) continue
    upsets.push({
      match: matchRef(m, players),
      winnerRate: winner.winRate,
      loserRate: loser.winRate,
    })
  }
  return upsets.sort(
    (a, b) => upsetGap(b) - upsetGap(a) || b.match.playedAt - a.match.playedAt,
  )
}

/**
 * The one place where the aggregates shared by `roomWrapped` and
 * `playerWrapped` are computed: per-player tallies, the roster order, title
 * records and upsets.
 */
export function yearStats(input: WrappedInput): YearStats {
  const matches = wrappedMatches(input)
  const titles = titleRecords(input.tournaments, input.year)

  // `matches` is chronological, so every player's own list is as well.
  const matchesOf = new Map<PlayerId, WrappedMatch[]>()
  for (const m of matches) {
    for (const id of [m.winner, m.loser]) {
      const own = matchesOf.get(id)
      if (own) own.push(m)
      else matchesOf.set(id, [m])
    }
  }

  const players: PlayerYear[] = []
  for (const [id, own] of matchesOf) {
    players.push(playerYear(id, nameOf(input.players, id), own, titles.get(id) ?? NO_TITLES))
  }
  players.sort(compareByActivity)

  const byId = new Map<PlayerId, PlayerYear>()
  for (const player of players) byId.set(player.playerId, player)

  const upsets = findUpsets(matches, byId, input.players)
  for (const upset of upsets) {
    byId.get(upset.match.winnerId)?.upsetWins.push(upset)
  }

  return {
    year: input.year,
    matches,
    players,
    byId,
    matchDays: countMatchDays(matches),
    titles,
    upsets,
  }
}
