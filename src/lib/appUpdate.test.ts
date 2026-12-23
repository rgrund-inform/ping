import { describe, expect, test } from 'bun:test'
import {
  updateOnTheWay,
  watchForUpdate,
  type InstallingWorker,
  type UpdatableRegistration,
  type WatchableRegistration,
} from './appUpdate'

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

/** A service worker whose state the test sets by hand. */
function fakeWorker(): InstallingWorker & { become(state: string): void } {
  const listeners: (() => void)[] = []
  const w = {
    state: 'installing',
    addEventListener(_type: 'statechange', listener: () => void) {
      listeners.push(listener)
    },
    become(state: string) {
      w.state = state
      for (const listener of listeners) listener()
    },
  }
  return w
}

/** A registration on a device that already runs a version, unless `active` says otherwise. */
function watchable(
  state: Partial<WatchableRegistration> = {},
): WatchableRegistration & { find(worker: InstallingWorker): void } {
  const listeners: (() => void)[] = []
  const r = {
    active: { state: 'activated' } as unknown,
    installing: null as InstallingWorker | null,
    waiting: null as InstallingWorker | null,
    addEventListener(_type: 'updatefound', listener: () => void) {
      listeners.push(listener)
    },
    /** The browser has found a new worker and starts installing it. */
    find(worker: InstallingWorker) {
      r.installing = worker
      for (const listener of listeners) listener()
    },
    ...state,
  }
  return r
}

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

describe('watchForUpdate', () => {
  test('reports nothing while no newer version is found', () => {
    const reports: boolean[] = []
    watchForUpdate(watchable(), (updating) => reports.push(updating))
    expect(reports).toEqual([])
  })

  test('reports a version that is already installing when the page starts', () => {
    const reports: boolean[] = []
    watchForUpdate(watchable({ installing: fakeWorker() }), (updating) => reports.push(updating))
    expect(reports).toEqual([true])
  })

  test('reports a version that is installed and waiting', () => {
    const reports: boolean[] = []
    watchForUpdate(watchable({ waiting: fakeWorker() }), (updating) => reports.push(updating))
    expect(reports).toEqual([true])
  })

  test('reports a version the browser finds later, once', () => {
    const reports: boolean[] = []
    const registration = watchable()
    watchForUpdate(registration, (updating) => reports.push(updating))
    const worker = fakeWorker()
    registration.find(worker)
    registration.find(worker)
    worker.become('installed')
    worker.become('activating')
    expect(reports).toEqual([true])
  })

  test('a first install reports nothing: no older version, no reload', () => {
    const reports: boolean[] = []
    const registration = watchable({ active: null, installing: fakeWorker() })
    watchForUpdate(registration, (updating) => reports.push(updating))
    registration.find(fakeWorker())
    expect(reports).toEqual([])
  })

  test('takes the notice back when the install fails', () => {
    const reports: boolean[] = []
    const registration = watchable()
    watchForUpdate(registration, (updating) => reports.push(updating))
    const worker = fakeWorker()
    registration.find(worker)
    worker.become('redundant')
    expect(reports).toEqual([true, false])
  })

  test('takes the notice back when the reload does not come', async () => {
    const reports: boolean[] = []
    const registration = watchable()
    watchForUpdate(registration, (updating) => reports.push(updating), 20)
    const worker = fakeWorker()
    registration.find(worker)
    worker.become('activated')
    expect(reports).toEqual([true])
    await wait(60)
    expect(reports).toEqual([true, false])
  })

  test('a replaced worker does not take back the notice of the newer one', async () => {
    const reports: boolean[] = []
    const registration = watchable()
    watchForUpdate(registration, (updating) => reports.push(updating), 20)
    const first = fakeWorker()
    const second = fakeWorker()
    registration.find(first)
    registration.find(second)
    first.become('redundant')
    await wait(60)
    expect(reports).toEqual([true, true])
  })
})
