import { expect, it } from 'vitest'
import { matchesName } from '../src/renderer/src/lib/util'
import pages from '../src/renderer/src/lib/libraryPages.json'
import { resourceById } from '../src/shared/resources'

it('finds clients by partial names, either name order, and unaccented input', () => {
  expect(matchesName('Zoë García', 'gar, zoe')).toBe(true)
  expect(matchesName('Alex Chen', 'Al Ch')).toBe(true)
  expect(matchesName('Alex Rivera', 'Al Ch')).toBe(false)
})

it('keeps the page index aligned with the library and independent of assignment', () => {
  for (const key of [...Object.keys(pages.counts), ...Object.keys(pages.landscape), ...pages.images]) {
    const [id, index] = key.split('/')
    expect(resourceById(id)?.parts?.[Number(index)]?.format, key).toBe('pdf')
  }
  expect(Object.values(pages.counts).every((n) => Number.isInteger(n) && n > 0)).toBe(true)
  expect(pages.counts['f78b9989/1']).toBe(47)
  expect(pages.images).toContain('f78b9989/7')
})
