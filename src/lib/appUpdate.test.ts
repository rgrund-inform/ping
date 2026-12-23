import { describe, expect, test } from 'bun:test'
import { updateOnTheWay, type UpdatableRegistration } from './appUpdate'

/** A registration whose update check does what `onUpdate` says. */
function registration(
  onUpdate: (r: UpdatableRegistration) => Promise<unknown>,
  state: Partial<UpdatableRegistration> = {},
): UpdatableRegistration & { checks: number } {
  const r = {
    installing: null,
    waiting: null,
    checks: 0,
    update() {
      r.checks++
      return onUpdate(r)
    },
    ...state,
  }
  return r
}

const worker = { state: 'installing' }

describe('updateOnTheWay', () => {
  test('no registration means no update (first visit, no service worker)', async () => {
    expect(await updateOnTheWay(undefined)).toBe(false)
  })

  test('a worker that is already installing or waiting needs no check', async () => {
    const installing = registration(async () => {}, { installing: worker })
    expect(await updateOnTheWay(installing)).toBe(true)
    expect(installing.checks).toBe(0)

    const waiting = registration(async () => {}, { waiting: worker })
    expect(await updateOnTheWay(waiting)).toBe(true)
    expect(waiting.checks).toBe(0)
  })

  test('the check finds a new version', async () => {
    const r = registration(async (self) => {
      self.installing = worker
    })
    expect(await updateOnTheWay(r)).toBe(true)
    expect(r.checks).toBe(1)
  })

  test('the check finds nothing new', async () => {
    expect(await updateOnTheWay(registration(async () => {}))).toBe(false)
  })

  test('a failed check (offline) is "no update"', async () => {
    const r = registration(() => Promise.reject(new TypeError('Failed to fetch')))
    expect(await updateOnTheWay(r)).toBe(false)
  })

  test('a check that does not answer in time is "no update"', async () => {
    const never = registration(() => new Promise(() => {}))
    const started = Date.now()
    expect(await updateOnTheWay(never, 30)).toBe(false)
    expect(Date.now() - started).toBeLessThan(1000)
  })

  test('an answer that arrives just before the timeout still counts', async () => {
    const r = registration(async (self) => {
      await new Promise((resolve) => setTimeout(resolve, 10))
      self.installing = worker
    })
    expect(await updateOnTheWay(r, 500)).toBe(true)
  })
})
