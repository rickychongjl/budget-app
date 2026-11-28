import { describe, expect, test } from 'vitest'
import { placeOf, tabTapAction } from './routes'

describe('placeOf', () => {
  test.each([
    ['/', '', { tab: 'home', depth: 0 }],
    ['/onboarding', '', { tab: 'home', depth: 1 }],
    ['/activity', '', { tab: 'activity', depth: 0 }],
    ['/activity', '?kind=Credit', { tab: 'activity', depth: 0 }],
    ['/activity', '?cycle=c1&category=k1', { tab: 'activity', depth: 1 }],
    ['/cycles', '', { tab: 'cycles', depth: 0 }],
    ['/cycles/c1', '', { tab: 'cycles', depth: 1 }],
    ['/settings', '', { tab: 'settings', depth: 0 }],
    ['/settings/categories', '', { tab: 'settings', depth: 1 }],
  ])('%s%s is %o', (pathname, search, place) => {
    expect(placeOf(pathname, search)).toEqual(place)
  })
})

describe('tabTapAction', () => {
  test('another tab switches', () => expect(tabTapAction({ tab: 'home', depth: 0 }, 'cycles')).toBe('switch'))
  test('the same tab at its root scrolls to the top', () => expect(tabTapAction({ tab: 'cycles', depth: 0 }, 'cycles')).toBe('scroll-top'))
  test('the same tab from a pushed screen pops to its root', () => expect(tabTapAction({ tab: 'cycles', depth: 1 }, 'cycles')).toBe('pop-to-root'))
})
