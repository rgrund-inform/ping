import { describe, expect, test } from 'bun:test'
import { QUICK_ABORT_MS, classifyShareError, messageWithLink, shareSheetData } from './shareSheet'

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

const title = 'Ping Wrapped 2026'
const text = 'Our year at the table: 412 matches.\nWho are you?'
const link = 'https://example.org/app/#/wrapped/2026?s=space&r=key&y=2026'

describe('messageWithLink', () => {
  test('puts the link on its own line under the text', () => {
    expect(messageWithLink(text, link)).toBe(`${text}\n${link}`)
  })

  test('without a link it is the text alone', () => {
    expect(messageWithLink(text)).toBe(text)
    expect(messageWithLink(text, '')).toBe(text)
  })
})

describe('shareSheetData', () => {
  test('with a link, the text carries it', () => {
    expect(shareSheetData(title, text, link)).toEqual({ title, text: `${text}\n${link}` })
  })

  test('without a link only the text is shared', () => {
    expect(shareSheetData(title, text)).toEqual({ title, text })
    expect(shareSheetData(title, text, '')).toEqual({ title, text })
  })

  test('the link is handed over once: inside the text, not as url too', () => {
    const data = shareSheetData(title, text, link)
    expect(Object.keys(data).sort()).toEqual(['text', 'title'])
    expect(data.text?.split(link)).toHaveLength(2)
  })

  test('shares the very string that Copy copies', () => {
    expect(shareSheetData(title, text, link).text).toBe(messageWithLink(text, link))
    expect(shareSheetData(title, text).text).toBe(messageWithLink(text))
  })
})
