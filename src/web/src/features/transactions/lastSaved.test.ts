import { describe, expect, test } from 'vitest'
import { isFresh } from './lastSaved'

describe('isFresh', () => {
  test('the row the money went into, just now', () => expect(isFresh({ categoryId: 'a', at: 1000 }, 'a', 2000)).toBe(true))
  test('another row', () => expect(isFresh({ categoryId: 'a', at: 1000 }, 'b', 2000)).toBe(false))
  test('a save from a while ago', () => expect(isFresh({ categoryId: 'a', at: 1000 }, 'a', 9000)).toBe(false))
  test('nothing saved', () => expect(isFresh(null, 'a')).toBe(false))
})
