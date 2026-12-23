/**
 * Read keys: read-only access to one slice of a sync space, for links that are
 * safe to post in a chat (a join link lets its holder edit the space).
 *
 * A read key is HMAC-SHA256 over a scope, keyed with the space's token hash:
 *
 *   readKey = HMAC(sha256Hex(token), "ping-read-v1:" + scope)
 *
 * - Every member device can derive it from the token it already holds.
 * - The Worker can check it from the token hash it already stores, so there is
 *   nothing to mint, store or migrate.
 * - It cannot be turned into the token (which `/sync` requires) nor into the
 *   key of another scope.
 *
 * A scope only means something because the server filters by it: `rowsInScope`
 * decides what a key may read. Add a scope by extending `ReadScope`,
 * `scopeString`, `parseScope` and `rowsInScope` — the four must agree.
 *
 * There is no revocation: a key is valid as long as the space's token is.
 */
import type { Tournament } from '../../types'
import { sha256Hex } from './hash'
import type { SyncRow } from './protocol'

/** What a read key may read. `wrapped`: the tournaments played in one calendar year. */
export type ReadScope = { kind: 'wrapped'; year: number }

/** Read keys are 32 bytes, base64url without padding (43 chars). */
export const READ_KEY_PATTERN = /^[A-Za-z0-9_-]{43}$/

const SCOPE_PATTERN = /^wrapped:([1-9]\d{3})$/
/** Domain separation: bump the version if the derivation ever changes. */
const KEY_LABEL = 'ping-read-v1'
const HOUR_MS = 60 * 60 * 1000

/** Canonical text form of a scope, as signed and as sent in the `scope` query. */
export function scopeString(scope: ReadScope): string {
  return `${scope.kind}:${scope.year}`
}

/** Strict inverse of `scopeString`; anything else is rejected. */
export function parseScope(value: unknown): ReadScope | null {
  if (typeof value !== 'string') return null
  const match = SCOPE_PATTERN.exec(value)
  return match ? { kind: 'wrapped', year: Number(match[1]) } : null
}

function base64url(bytes: Uint8Array): string {
  let binary = ''
  for (const byte of bytes) binary += String.fromCharCode(byte)
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

/** Server side: the key for `scope` in the space whose token hashes to `tokenHash`. */
export async function deriveReadKey(tokenHash: string, scope: ReadScope): Promise<string> {
  const encoder = new TextEncoder()
  const key = await crypto.subtle.importKey(
    'raw',
    encoder.encode(tokenHash),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  )
  const mac = await crypto.subtle.sign('HMAC', key, encoder.encode(`${KEY_LABEL}:${scopeString(scope)}`))
  return base64url(new Uint8Array(mac))
}

/** Client side: the key for `scope`, from the space token this device holds. */
export async function readKeyForToken(token: string, scope: ReadScope): Promise<string> {
  return deriveReadKey(await sha256Hex(token), scope)
}

/**
 * The live rows a key for `scope` may read: the tournaments of the scope's
 * year and the players that appear in them. Tombstones are never returned.
 *
 * A tournament is returned whole (titles and standings need all its matches),
 * so one that runs across New Year is readable with either year's key.
 *
 * The server does not know the viewer's time zone, so the year is cut as wide
 * as local years reach: it starts 14 hours before UTC's (UTC+14) and ends 12
 * hours after it (UTC-12). The client makes the exact cut. Rows are whatever
 * clients pushed, so every field is checked before use and a malformed row is
 * simply out of scope.
 */
export function rowsInScope(rows: SyncRow[], scope: ReadScope): SyncRow[] {
  const from = Date.UTC(scope.year, 0, 1) - 14 * HOUR_MS
  const to = Date.UTC(scope.year + 1, 0, 1) + 12 * HOUR_MS

  const tournaments: SyncRow[] = []
  const playerIds = new Set<string>()
  for (const row of rows) {
    if (row.kind !== 'tournament' || row.body === null) continue
    if (!playedWithin(row.body, from, to)) continue
    tournaments.push(row)
    for (const id of playersOf(row.body)) playerIds.add(id)
  }

  const players = rows.filter(
    (row) => row.kind === 'player' && row.body !== null && playerIds.has(row.id),
  )
  return [...players, ...tournaments]
}

/**
 * True when the tournament was completed, or had a result recorded, in
 * [from, to). A result is what Wrapped counts as one (`isPlayed` in
 * wrapped/matches.ts): a bye is not, or a knockout would also belong to the
 * year its bracket was drawn in.
 */
function playedWithin(t: Tournament, from: number, to: number): boolean {
  const within = (ts: unknown) => typeof ts === 'number' && ts >= from && ts < to
  if (within(t.completedAt)) return true
  if (!Array.isArray(t.matches)) return false
  for (const m of t.matches) {
    if (m === null || typeof m !== 'object' || m.bye) continue
    if (m.winnerSide !== 'a' && m.winnerSide !== 'b') continue
    if (typeof m.a !== 'string' || typeof m.b !== 'string') continue
    if (within(m.playedAt ?? t.startedAt ?? t.createdAt)) return true
  }
  return false
}

/** Everyone on the roster or in a match of the tournament. */
function playersOf(t: Tournament): string[] {
  const ids: string[] = []
  if (Array.isArray(t.players)) {
    for (const id of t.players) {
      if (typeof id === 'string') ids.push(id)
    }
  }
  if (Array.isArray(t.matches)) {
    for (const m of t.matches) {
      if (m === null || typeof m !== 'object') continue
      if (typeof m.a === 'string') ids.push(m.a)
      if (typeof m.b === 'string') ids.push(m.b)
    }
  }
  return ids
}
