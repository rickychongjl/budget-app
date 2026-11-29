import { describe, expect, test } from 'vitest'
import { shouldGoBack, startsEdgeSwipe, swipeIntent, swipeOffset } from './edgeSwipe'

describe('edge swipe back', () => {
  test('starts only at the leading edge of a pushed screen', () => {
    expect(startsEdgeSwipe(10, 1)).toBe(true)
    expect(startsEdgeSwipe(40, 1)).toBe(false)
    expect(startsEdgeSwipe(10, 0)).toBe(false)
  })

  test('waits for the finger to say which way, then tells a swipe from a scroll', () => {
    expect(swipeIntent(3, 2)).toBe('pending')
    expect(swipeIntent(20, 5)).toBe('back')
    expect(swipeIntent(5, 20)).toBe('scroll')
    expect(swipeIntent(-20, 0)).toBe('scroll')
  })

  test('goes back past a third of the width, or on a flick', () => {
    expect(shouldGoBack(140, 390, 0)).toBe(true)
    expect(shouldGoBack(100, 390, 0.1)).toBe(false)
    expect(shouldGoBack(40, 390, 0.8)).toBe(true)
    expect(shouldGoBack(8, 390, 2)).toBe(false)
    expect(shouldGoBack(-30, 390, 1)).toBe(false)
  })

  test('the screen never moves left of where it rests', () => {
    expect(swipeOffset(-20)).toBe(0)
    expect(swipeOffset(50)).toBe(50)
  })
})
