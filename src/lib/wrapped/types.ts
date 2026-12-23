/**
 * Types for "Ping Wrapped", the year-in-review story.
 *
 * Three layers, each pure:
 *   matches.ts            tournaments → WrappedMatch[] for one calendar year
 *   room.ts / player.ts   WrappedMatch[] → RoomWrapped / PlayerWrapped (numbers only)
 *   slides.ts             stats → Slide[] (all copy lives there)
 * The Vue components under `components/wrapped/` only render `Slide`s.
 */
import type { Player, PlayerId, Tournament } from '../../types'

export interface WrappedInput {
  players: Record<PlayerId, Player>
  tournaments: Tournament[]
  /** Calendar year in local time. */
  year: number
}

/** A played, non-bye match with both players known. */
export interface WrappedMatch {
  id: string
  tournamentId: string
  tournamentName: string
  winner: PlayerId
  loser: PlayerId
  /** null for a win-only (quick mode) result. */
  loserScore: number | null
  maxScore: number
  playedAt: number
  /** Estimated seconds at the table, see `estimateDurations`. */
  seconds: number
}

/** One row of a leaderboard. What `value` and `of` mean is documented per list. */
export interface RankEntry {
  playerId: PlayerId
  name: string
  value: number
  of?: number
}

export interface PairRecord {
  a: PlayerId
  aName: string
  b: PlayerId
  bName: string
  aWins: number
  bWins: number
  matches: number
}

export interface MatchRef {
  winnerId: PlayerId
  winnerName: string
  loserId: PlayerId
  loserName: string
  maxScore: number
  loserScore: number | null
  playedAt: number
  tournamentName: string
}

/** A win against an opponent with a clearly better season win rate. */
export interface Upset {
  match: MatchRef
  /** Season win rates, 0..1. */
  winnerRate: number
  loserRate: number
}

export interface Improvement {
  playerId: PlayerId
  name: string
  /** Win rate (0..1) in the first / second half of the player's own matches. */
  before: number
  after: number
}

export interface RoomWrapped {
  year: number
  matches: number
  /** Tournaments with at least one match played in the year. */
  tournaments: number
  /** Players with at least one match in the year. */
  players: number
  matchDays: number
  firstMatchAt: number | null
  lastMatchAt: number | null
  /** Points of both players over all matches that have a scoreline. */
  points: number
  scoredMatches: number
  /** Estimated time at the table over all matches. */
  seconds: number
  /** Matches per month, index 0 = January. */
  byMonth: number[]
  /** Matches per weekday, index 0 = Sunday. */
  byWeekday: number[]
  /** Matches per hour of day, index 0..23. */
  byHour: number[]
  /** `day` is the local midnight of that day. */
  biggestDay: { day: number; matches: number } | null

  /** Everyone with a match, most matches first. value = matches, of = match days. */
  roster: RankEntry[]
  /** value = tournaments won, of = tournaments entered. Only tournaments with 3+ players. */
  titles: RankEntry[]
  /** value = win rate 0..1, of = matches. Only players with MIN_MATCHES_RATE matches. */
  winRate: RankEntry[]
  /** value = longest win streak (at least 3). */
  streaks: RankEntry[]

  topPairing: PairRecord | null
  /** Most even pairing with at least MIN_PAIR_MATCHES_CLOSEST matches. */
  closestPairing: PairRecord | null
  /** Matches where the loser was one point short. */
  deciders: number
  /** value = deciders won, of = deciders played; best rate first, min MIN_DECIDERS. */
  clutch: RankEntry[]
  /** Matches won to nil. */
  shutouts: number
  upset: Upset | null
  /** Biggest gain first; only gains of at least 5 points. */
  improved: Improvement[]
}

export interface OpponentRecord {
  opponentId: PlayerId
  opponentName: string
  matches: number
  wins: number
  losses: number
}

export type PersonaKey =
  | 'champion'
  | 'sharpshooter'
  | 'regular'
  | 'closer'
  | 'riser'
  | 'giant-killer'
  | 'streak'
  | 'thriller'
  | 'guest'

export interface Persona {
  key: PersonaKey
  /** 1-based rank in the persona's stat among the regulars; null for 'guest'. */
  rank: number | null
  /** Number of regulars ranked in that stat; null for 'guest'. */
  of: number | null
}

export interface PlayerWrapped {
  year: number
  playerId: PlayerId
  name: string
  matches: number
  wins: number
  losses: number
  winRate: number
  /** 1-based position by matches played among `activePlayers`. */
  activityRank: number
  activePlayers: number
  matchDays: number
  roomMatchDays: number
  /** Tournaments with at least one of the player's matches in the year. */
  tournaments: number
  seconds: number
  /** Points in matches with a scoreline. */
  pointsFor: number
  pointsAgainst: number
  busiestDay: { day: number; matches: number; wins: number } | null
  /** Index 0 = January. */
  byMonth: { matches: number; wins: number }[]
  /** Best win rate among months with at least MIN_MONTH_MATCHES matches. */
  bestMonth: { month: number; matches: number; wins: number } | null
  /** Win rate in the first / second half of own matches; null below MIN_MATCHES_RATE. */
  halves: { before: number; after: number } | null

  mostPlayed: OpponentRecord | null
  /** Most even head-to-head (`rivalryGap`) with at least MIN_PAIR_MATCHES matches. */
  rival: OpponentRecord | null
  /** Best winning record with at least MIN_PAIR_MATCHES matches (win rate above 50 %). */
  bestRecord: OpponentRecord | null
  /** Worst losing record with at least MIN_PAIR_MATCHES matches (win rate below 50 %). */
  worstRecord: OpponentRecord | null

  longestStreak: { n: number; from: number; to: number } | null
  /** Days with at least PERFECT_DAY_MIN matches and no loss. */
  perfectDays: number
  deciders: { wins: number; losses: number }
  shutouts: { dealt: number; received: number }
  /** Tournaments with 3+ players. */
  titles: number
  /** Top-three finishes that are also in the top half of the field (titles included). */
  podiums: number
  tournamentsRanked: number
  /** The player's win with the largest season win-rate gap, if it counts as an upset. */
  upsetWin: Upset | null
  persona: Persona
}

// ---- thresholds ----
/** Minimum matches in the year for rate-based awards and for being a "regular". */
export const MIN_MATCHES_RATE = 20
/** Minimum matches between two players for best / worst record and rival. */
export const MIN_PAIR_MATCHES = 5
export const MIN_PAIR_MATCHES_CLOSEST = 10
/** Minimum one-point finishes for the clutch ranking. */
export const MIN_DECIDERS = 10
export const MIN_MONTH_MATCHES = 5
export const PERFECT_DAY_MIN = 4
/** Minimum matches for the "most improved" comparison. */
export const MIN_MATCHES_IMPROVED = 40
/** Season win-rate gap (0..1) from which a win counts as an upset. */
export const UPSET_MIN_GAP = 0.2
/** Only tournaments with at least this many players count as a title. */
export const TITLE_MIN_PLAYERS = 3

// ---- slides ----
export type SlideTheme = 'teal' | 'sunset' | 'violet' | 'lime' | 'berry' | 'night'

interface SlideBase {
  /** Stable key, unique within a story. */
  id: string
  theme: SlideTheme
  /** Small caps line above the content. */
  kicker?: string
  /** Small print at the bottom, e.g. how a number is calculated. */
  note?: string
}

export interface BigNumber {
  value: number
  label: string
  prefix?: string
  suffix?: string
  /** Decimal places while counting up and at rest. Default 0. */
  decimals?: number
}

export interface RankingRow {
  name: string
  /** Preformatted, e.g. "84 %" or "41". */
  value: string
  /** 0..1, bar length relative to the leader. */
  share: number
  detail?: string
  highlight?: boolean
}

export interface Bar {
  label: string
  value: number
  highlight?: boolean
}

export interface PickerEntry {
  playerId: PlayerId
  name: string
  detail: string
}

export interface SlideAction {
  id: 'share' | 'pick' | 'replay' | 'close'
  label: string
  icon: string
}

export type Slide =
  | (SlideBase & { kind: 'cover'; title: string; subtitle?: string; text?: string })
  /** One to four big numbers that count up. */
  | (SlideBase & { kind: 'numbers'; title?: string; items: BigNumber[]; text?: string })
  | (SlideBase & { kind: 'ranking'; title: string; rows: RankingRow[]; text?: string })
  | (SlideBase & { kind: 'bars'; title: string; bars: Bar[]; headline?: string; text?: string })
  | (SlideBase & {
      kind: 'versus'
      title: string
      left: { name: string; score: string }
      right: { name: string; score: string }
      text?: string
    })
  /** A headline with one oversized word or phrase (persona, upset, record). */
  | (SlideBase & { kind: 'statement'; title: string; big: string; text?: string })
  | (SlideBase & { kind: 'picker'; title: string; text?: string; players: PickerEntry[] })
  | (SlideBase & {
      kind: 'summary'
      title: string
      subtitle?: string
      badge?: string
      stats: { label: string; value: string }[]
      actions: SlideAction[]
    })
