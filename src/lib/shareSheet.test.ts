import { describe, expect, test } from 'bun:test'
import { QUICK_ABORT_MS, classifyShareError } from './shareSheet'

const abort = new DOMException('Share canceled', 'AbortError')

describe('classifyShareError', () => {
  test('an abort after the sheet had time to open is the user closing it', () => {
    expect(classifyShareError(abort, QUICK_ABORT_MS)).toBe('dismissed')
    expect(classifyShareError(abort, 8000)).toBe('dismissed')
  })

  test('an abort that comes back at once means no sheet ever opened', () => {
    expect(classifyShareError(abort, 0)).toBe('failed')
    expect(classifyShareError(abort, QUICK_ABORT_MS - 1)).toBe('failed')
  })

  test('every other error is a failure, however late', () => {
    expect(classifyShareError(new DOMException('no gesture', 'NotAllowedError'), 5000)).toBe('failed')
    expect(classifyShareError(new TypeError('bad url'), 5000)).toBe('failed')
    expect(classifyShareError('AbortError', 5000)).toBe('failed')
    expect(classifyShareError(null, 5000)).toBe('failed')
    expect(classifyShareError(undefined, 5000)).toBe('failed')
  })

  test('an AbortError from another realm still counts (no instanceof)', () => {
    expect(classifyShareError({ name: 'AbortError' }, 5000)).toBe('dismissed')
  })
})
