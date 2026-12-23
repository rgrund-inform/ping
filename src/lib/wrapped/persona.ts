/**
 * Personas: every regular gets the award they stand out in most, and the room
 * gets as many different awards as possible.
 */
import type { PlayerId } from '../../types'
import { MIN_STREAK, type PlayerYear, type YearStats } from './matches'
import {
  MIN_DECIDERS,
  MIN_MATCHES_IMPROVED,
  MIN_MATCHES_RATE,
  type Persona,
  type PersonaKey,
} from './types'

export type RankedPersonaKey = Exclude<PersonaKey, 'guest'>

/** Also the order of preference when two personas offer the same rank. */
export const PERSONA_ORDER: RankedPersonaKey[] = [
  'champion',
  'sharpshooter',
  'regular',
  'closer',
  'riser',
  'giant-killer',
  'streak',
  'thriller',
]

/**
 * A regular's value in each persona's stat, higher is better. A missing key
 * means the player is not eligible for that persona.
 */
export type PersonaScores = Partial<Record<RankedPersonaKey, number>>

export interface PersonaContender {
  playerId: PlayerId
  name: string
  matches: number
  scores: PersonaScores
}

export const GUEST: Persona = { key: 'guest', rank: null, of: null }

/**
 * The stat behind each persona for one player, left out where the player is
 * not eligible:
 *   champion      titles won (at least one)
 *   sharpshooter  win rate
 *   regular       match days
 *   closer        share of deciders won (MIN_DECIDERS deciders)
 *   riser         win-rate gain between the halves of the year (MIN_MATCHES_IMPROVED matches, gain > 0)
 *   giant-killer  upset wins (at least one)
 *   streak        longest win streak (MIN_STREAK or longer)
 *   thriller      share of scored matches that were deciders (MIN_MATCHES_RATE scored matches)
 */
export function personaScores(player: PlayerYear): PersonaScores {
  const scores: PersonaScores = {
    sharpshooter: player.winRate,
    regular: player.matchDays,
  }
  if (player.titles.won >= 1) scores.champion = player.titles.won

  const deciders = player.deciders.wins + player.deciders.losses
  if (deciders >= MIN_DECIDERS) scores.closer = player.deciders.wins / deciders

  const gain = player.halves.after - player.halves.before
  if (player.matches.length >= MIN_MATCHES_IMPROVED && gain > 0) scores.riser = gain

  if (player.upsetWins.length >= 1) scores['giant-killer'] = player.upsetWins.length

  const streak = player.longestStreak?.n ?? 0
  if (streak >= MIN_STREAK) scores.streak = streak

  if (player.scoredMatches >= MIN_MATCHES_RATE) {
    scores.thriller = deciders / player.scoredMatches
  }
  return scores
}

/** A persona a contender could get, with their rank in its stat. */
interface Candidate {
  contender: PersonaContender
  key: RankedPersonaKey
  rank: number
  of: number
}

/**
 * Every eligible (contender, persona) combination. Contenders with the same
 * score share a rank (1, 1, 3); `of` is the number of eligible contenders.
 */
function rankCandidates(contenders: PersonaContender[]): Candidate[] {
  const candidates: Candidate[] = []
  for (const key of PERSONA_ORDER) {
    const eligible: { contender: PersonaContender; score: number }[] = []
    for (const contender of contenders) {
      const score = contender.scores[key]
      if (score !== undefined) eligible.push({ contender, score })
    }
    for (const entry of eligible) {
      let better = 0
      for (const other of eligible) {
        if (other.score > entry.score) better++
      }
      candidates.push({ contender: entry.contender, key, rank: better + 1, of: eligible.length })
    }
  }
  return candidates
}

/** Best rank first; then persona order, the more active player, name. */
function comparePick(a: Candidate, b: Candidate): number {
  return (
    a.rank - b.rank ||
    PERSONA_ORDER.indexOf(a.key) - PERSONA_ORDER.indexOf(b.key) ||
    b.contender.matches - a.contender.matches ||
    a.contender.name.localeCompare(b.contender.name) ||
    a.contender.playerId.localeCompare(b.contender.playerId)
  )
}

/**
 * Hands every contender one persona. Works in rounds: within a round each
 * persona is given out at most once, always to the best-ranked candidate
 * among the players still without one. When the round has nothing left to
 * offer, the next round makes all personas available again for the remaining
 * players. So the best player of a stat gets its persona, and a room of
 * eight regulars can end up with eight different personas.
 *
 * A contender without any score cannot be ranked and gets 'guest'.
 */
export function assignPersonas(contenders: PersonaContender[]): Map<PlayerId, Persona> {
  const assigned = new Map<PlayerId, Persona>()
  let open = rankCandidates(contenders).sort(comparePick)

  while (open.length > 0) {
    // One round. `open` is sorted best first, and a candidate that is skipped
    // stays unavailable for the rest of the round, so a single pass picks the
    // same candidates as searching for the best remaining one again and again.
    const usedThisRound = new Set<RankedPersonaKey>()
    for (const candidate of open) {
      if (assigned.has(candidate.contender.playerId)) continue
      if (usedThisRound.has(candidate.key)) continue
      assigned.set(candidate.contender.playerId, {
        key: candidate.key,
        rank: candidate.rank,
        of: candidate.of,
      })
      usedThisRound.add(candidate.key)
    }
    open = open.filter((candidate) => !assigned.has(candidate.contender.playerId))
  }

  for (const contender of contenders) {
    if (!assigned.has(contender.playerId)) assigned.set(contender.playerId, GUEST)
  }
  return assigned
}

/** The persona of everyone with a match in the year; players below MIN_MATCHES_RATE are guests. */
export function yearPersonas(stats: YearStats): Map<PlayerId, Persona> {
  const contenders: PersonaContender[] = []
  for (const player of stats.players) {
    if (player.matches.length < MIN_MATCHES_RATE) continue
    contenders.push({
      playerId: player.playerId,
      name: player.name,
      matches: player.matches.length,
      scores: personaScores(player),
    })
  }
  const personas = assignPersonas(contenders)
  for (const player of stats.players) {
    if (!personas.has(player.playerId)) personas.set(player.playerId, GUEST)
  }
  return personas
}
