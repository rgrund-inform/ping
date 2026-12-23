import { describe, expect, test } from 'bun:test'
import type { Player, Tournament } from '../../types'
import { sha256Hex } from './hash'
import { TOKEN_PATTERN, type SyncRow } from './protocol'
import {
  READ_KEY_PATTERN,
  deriveReadKey,
  parseScope,
  readKeyForToken,
  rowsInScope,
  scopeString,
  type ReadScope,
} from './readKey'
import { buildWrappedUrl, linkYear, validSharedView } from './readLink'

const TOKEN = 'A'.repeat(20) + 'b_-9'.repeat(5) + 'xyz'
const OTHER_TOKEN = 'B'.repeat(43)
const SPACE = 'abcdefghijklmnopqrstuvwxyz'.slice(0, 20) + '234567'
const Y2026: ReadScope = { kind: 'wrapped', year: 2026 }
const Y2027: ReadScope = { kind: 'wrapped', year: 2027 }

describe('scopes', () => {
  test('round-trip through their text form', () => {
    expect(scopeString(Y2026)).toBe('wrapped:2026')
    expect(parseScope('wrapped:2026')).toEqual(Y2026)
  })

  test('anything but the exact form is rejected', () => {
    for (const bad of ['', 'wrapped', 'wrapped:', 'wrapped:26', 'wrapped:20260', 'wrapped:0099', 'wrapped:0000', 'wrapped:2026 ', ' wrapped:2026', 'WRAPPED:2026', 'wrapped:2026:x', 'tournament:abc', 'wrapped:２０２６', 'wrapped:2026\n']) {
      expect(parseScope(bad)).toBeNull()
    }
    expect(parseScope(null)).toBeNull()
    expect(parseScope(2026)).toBeNull()
    expect(parseScope(['wrapped:2026'])).toBeNull()
  })
})

describe('read keys', () => {
  test('are deterministic, well-formed and derived from the token hash', async () => {
    const key = await readKeyForToken(TOKEN, Y2026)
    expect(key).toMatch(READ_KEY_PATTERN)
    expect(await readKeyForToken(TOKEN, Y2026)).toBe(key)
    // What the server computes from its stored hash is what the client computes from the token.
    expect(await deriveReadKey(await sha256Hex(TOKEN), Y2026)).toBe(key)
  })

  test('differ per scope and per space token', async () => {
    const key = await readKeyForToken(TOKEN, Y2026)
    expect(await readKeyForToken(TOKEN, Y2027)).not.toBe(key)
    expect(await readKeyForToken(OTHER_TOKEN, Y2026)).not.toBe(key)
  })

  test('are neither the token nor its hash', async () => {
    const key = await readKeyForToken(TOKEN, Y2026)
    expect(TOKEN).toMatch(TOKEN_PATTERN)
    expect(key).not.toBe(TOKEN)
    // A read key presented as a sync token hashes to something else than the stored hash.
    expect(await sha256Hex(key)).not.toBe(await sha256Hex(TOKEN))
  })

  test('match a fixed vector, so the derivation cannot change by accident', async () => {
    // HMAC-SHA256(key = sha256Hex("t"), "ping-read-v1:wrapped:2026"), base64url.
    expect(await readKeyForToken('t', Y2026)).toBe(await expectedVector())
  })
})

/** Independent computation of the fixed vector with Bun's HMAC. */
async function expectedVector(): Promise<string> {
  const { createHmac, createHash } = await import('node:crypto')
  const tokenHash = createHash('sha256').update('t').digest('hex')
  return createHmac('sha256', tokenHash).update('ping-read-v1:wrapped:2026').digest('base64url')
}

// ---- rowsInScope ----

function player(id: string): SyncRow {
  const body: Player = { id, name: id.toUpperCase(), createdAt: 0, updatedAt: 0 }
  return { kind: 'player', id, body }
}

function tournament(
  id: string,
  players: string[],
  results: { a: string; b: string; at?: number }[],
  extra: Partial<Tournament> = {},
): SyncRow {
  const body: Tournament = {
    id,
    name: id,
    mode: 'round-robin',
    maxScore: 7,
    status: 'completed',
    createdAt: 0,
    updatedAt: 0,
    players,
    matches: results.map((r, i) => ({
      id: `${id}-${i}`,
      round: 1,
      a: r.a,
      b: r.b,
      winnerSide: 'a' as const,
      loserScore: 3,
      playedAt: r.at,
    })),
    bracketLocked: false,
    ...extra,
  }
  return { kind: 'tournament', id, body }
}

const utc = (y: number, m: number, d: number, h = 12) => Date.UTC(y, m, d, h)
const ids = (rows: SyncRow[]) => rows.map((r) => r.id).sort()

describe('rowsInScope', () => {
  test('returns the year\'s tournaments and only the players in them', () => {
    const rows = [
      player('a'),
      player('b'),
      player('c'),
      player('idle'),
      tournament('t2025', ['a', 'c'], [{ a: 'a', b: 'c', at: utc(2025, 5, 1) }]),
      tournament('t2026', ['a', 'b'], [{ a: 'a', b: 'b', at: utc(2026, 5, 1) }]),
      tournament('t2027', ['c', 'b'], [{ a: 'c', b: 'b', at: utc(2027, 5, 1) }]),
    ]
    expect(ids(rowsInScope(rows, Y2026))).toEqual(['a', 'b', 't2026'])
    expect(ids(rowsInScope(rows, Y2027))).toEqual(['b', 'c', 't2027'])
    expect(rowsInScope(rows, { kind: 'wrapped', year: 2030 })).toEqual([])
  })

  test('cuts the year as wide as local years reach, and no wider', () => {
    const rows = [
      player('a'),
      player('b'),
      // 31 Dec 2025 10:00 UTC is 1 Jan 2026 00:00 in UTC+14, the earliest 2026 anywhere.
      tournament('first', ['a', 'b'], [{ a: 'a', b: 'b', at: utc(2025, 11, 31, 10) }]),
      tournament('before', ['a', 'b'], [{ a: 'a', b: 'b', at: utc(2025, 11, 31, 10) - 1 }]),
      // 1 Jan 2027 12:00 UTC is 1 Jan 2027 00:00 in UTC-12, where 2026 ends last.
      tournament('last', ['a', 'b'], [{ a: 'a', b: 'b', at: utc(2027, 0, 1, 12) - 1 }]),
      tournament('after', ['a', 'b'], [{ a: 'a', b: 'b', at: utc(2027, 0, 1, 12) }]),
    ]
    expect(ids(rowsInScope(rows, Y2026))).toEqual(['a', 'b', 'first', 'last'])
  })

  test('a bye does not pull a knockout into the year its bracket was drawn', () => {
    const knockout = tournament('ko', ['a', 'b', 'c'], [{ a: 'a', b: 'b', at: utc(2026, 1, 10) }], {
      mode: 'knockout',
      startedAt: utc(2025, 11, 20),
    })
    if (knockout.body === null || knockout.kind !== 'tournament') throw new Error('fixture')
    // As buildSeededBracket leaves it: winner set, no playedAt, one side empty.
    knockout.body.matches.push({ id: 'ko-bye', round: 1, a: 'c', b: null, winnerSide: 'a', loserScore: null, bye: true })
    const rows = [player('a'), player('b'), player('c'), knockout]
    expect(rowsInScope(rows, { kind: 'wrapped', year: 2025 })).toEqual([])
    expect(ids(rowsInScope(rows, Y2026))).toEqual(['a', 'b', 'c', 'ko'])
  })

  test('a tournament across New Year is returned whole to both years', () => {
    const rows = [
      player('a'),
      player('b'),
      tournament('league', ['a', 'b'], [
        { a: 'a', b: 'b', at: utc(2025, 5, 1) },
        { a: 'a', b: 'b', at: utc(2026, 5, 1) },
      ]),
    ]
    const in2026 = rowsInScope(rows, Y2026).find((r) => r.id === 'league')
    expect(in2026?.kind === 'tournament' && in2026.body?.matches).toHaveLength(2)
    expect(ids(rowsInScope(rows, { kind: 'wrapped', year: 2025 }))).toEqual(['a', 'b', 'league'])
  })

  test('a tournament completed in the year counts even if its matches are older', () => {
    const rows = [
      player('a'),
      player('b'),
      tournament('t', ['a', 'b'], [{ a: 'a', b: 'b', at: utc(2025, 11, 20) }], {
        completedAt: utc(2026, 0, 10),
      }),
    ]
    expect(ids(rowsInScope(rows, Y2026))).toEqual(['a', 'b', 't'])
  })

  test('a match without playedAt falls back to the tournament start', () => {
    const rows = [
      player('a'),
      player('b'),
      tournament('t', ['a', 'b'], [{ a: 'a', b: 'b' }], { startedAt: utc(2026, 3, 1) }),
      tournament('old', ['a', 'b'], [{ a: 'a', b: 'b' }], { startedAt: utc(2024, 3, 1) }),
    ]
    expect(ids(rowsInScope(rows, Y2026))).toEqual(['a', 'b', 't'])
  })

  test('unplayed tournaments and tombstones are never returned', () => {
    const unplayed = tournament('setup', ['a', 'b'], [{ a: 'a', b: 'b', at: utc(2026, 5, 1) }], {
      status: 'running',
    })
    if (unplayed.body === null || unplayed.kind !== 'tournament') throw new Error('fixture')
    unplayed.body.matches[0].winnerSide = null
    const rows: SyncRow[] = [
      player('a'),
      player('b'),
      unplayed,
      { kind: 'tournament', id: 'gone', body: null, deletedAt: utc(2026, 5, 1) },
      { kind: 'player', id: 'ghost', body: null, deletedAt: utc(2026, 5, 1) },
    ]
    expect(rowsInScope(rows, Y2026)).toEqual([])
  })

  test('includes players who only appear in a match, not on the roster', () => {
    const rows = [
      player('a'),
      player('left'),
      tournament('t', ['a'], [{ a: 'a', b: 'left', at: utc(2026, 5, 1) }]),
    ]
    expect(ids(rowsInScope(rows, Y2026))).toEqual(['a', 'left', 't'])
  })

  test('malformed rows are out of scope instead of crashing the read', () => {
    const broken = [
      { kind: 'tournament', id: 'x', body: { id: 'x', updatedAt: 0, matches: 'nope' } },
      { kind: 'tournament', id: 'y', body: { id: 'y', updatedAt: 0, matches: [null, 7, { winnerSide: 'a' }] } },
      {
        kind: 'tournament',
        id: 'z',
        body: {
          id: 'z',
          updatedAt: 0,
          players: 'nope',
          matches: [
            // Not a result (a side is not a player id) …
            { winnerSide: 'a', playedAt: utc(2026, 5, 1), a: 5, b: 'a' },
            // … but this one is, so the row is in scope despite the junk around it.
            { winnerSide: 'b', playedAt: utc(2026, 5, 1), a: 'a', b: 'b' },
          ],
        },
      },
      {
        kind: 'tournament',
        id: 'junk-only',
        body: { id: 'junk-only', updatedAt: 0, matches: [{ winnerSide: 'a', playedAt: utc(2026, 5, 1), a: 5, b: 'a' }] },
      },
      player('a'),
    ] as unknown as SyncRow[]
    expect(ids(rowsInScope(broken, Y2026))).toEqual(['a', 'z'])
  })
})

describe('read-only links', () => {
  test('carry space id and read key, never a join route', async () => {
    const readKey = await readKeyForToken(TOKEN, Y2026)
    const url = buildWrappedUrl({ spaceId: SPACE, readKey }, 2026, 'https://example.github.io/ping/')
    expect(url).toBe(`https://example.github.io/ping/#/wrapped/2026?s=${SPACE}&r=${readKey}&y=2026`)
    expect(url).not.toContain(TOKEN)
    expect(url).not.toContain('join')
  })

  test('linkYear reads a four-digit year and nothing else', () => {
    expect(linkYear('2026')).toBe(2026)
    for (const bad of ['', '26', '0099', '20260', '2026x', ' 2026', undefined, null, 2026, ['2026']]) {
      expect(linkYear(bad)).toBeNull()
    }
  })

  test('validSharedView accepts well-formed values only', async () => {
    const readKey = await readKeyForToken(TOKEN, Y2026)
    expect(validSharedView(SPACE, readKey)).toEqual({ spaceId: SPACE, readKey })
    expect(validSharedView(SPACE.toUpperCase(), readKey)).toBeNull()
    expect(validSharedView(SPACE, readKey.slice(1))).toBeNull()
    expect(validSharedView(SPACE, undefined)).toBeNull()
    expect(validSharedView([SPACE], readKey)).toBeNull()
  })
})
