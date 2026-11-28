import { describe, expect, test } from 'vitest'
import { dragOffset, shouldDismiss } from './sheetDrag'

describe('shouldDismiss', () => {
  test('a slow drag past 30% of the height closes', () => expect(shouldDismiss(181, 600, 0.05)).toBe(true))
  test('a slow drag short of 30% springs back', () => expect(shouldDismiss(170, 600, 0.05)).toBe(false))
  test('a short fast flick closes', () => expect(shouldDismiss(40, 600, 0.9)).toBe(true))
  test('a tiny twitch is not a flick, however fast', () => expect(shouldDismiss(5, 600, 2)).toBe(false))
  test('dragged up, it never closes', () => expect(shouldDismiss(-30, 600, 2)).toBe(false))
})

describe('dragOffset', () => {
  test('down follows the finger 1:1', () => expect(dragOffset(80)).toBe(80))
  test('up gives a little and stops', () => {
    expect(dragOffset(-4)).toBeCloseTo(-4)
    expect(dragOffset(-400)).toBe(-12)
  })
})
