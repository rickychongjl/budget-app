// Where a screen sits in the app's navigation: which tab owns it and how deep it is. Pure data, no React and no DOM, so
// the same rules carry straight over to a native NavigationStack (docs/ios-native-mapping.md).
//
// Depth 0 is a tab's root. Anything deeper was pushed onto that tab's stack and has a Back button.

export type Tab = 'home' | 'activity' | 'cycles' | 'settings'

export type Place = { tab: Tab; depth: number }

// A drill-in (a row, a card) is a push and Back is a pop, as in a NavigationStack. Changing tabs, or a filter within a
// screen, is neither: it swaps in place.
// 'swipe' is a pop that finishes an edge swipe the finger already started (shell/useEdgeSwipe.ts).
export type Direction = 'push' | 'pop' | 'swipe' | 'none'

// pathname and search, as React Router's location gives them ("/cycles/abc", "?cycle=1").
export function placeOf(pathname: string, search = ''): Place {
  const parts = pathname.split('/').filter(Boolean)
  const [first] = parts
  if (first === 'activity') {
    // Reached from a category row it carries the cycle, and so it is pushed (it has a Back button).
    return { tab: 'activity', depth: new URLSearchParams(search).has('cycle') ? 1 : 0 }
  }
  if (first === 'cycles') return { tab: 'cycles', depth: Math.min(parts.length - 1, 1) }
  if (first === 'settings') return { tab: 'settings', depth: Math.min(parts.length - 1, 1) }
  // Onboarding is opened from Home's empty state and returns there.
  if (first === 'onboarding') return { tab: 'home', depth: 1 }
  return { tab: 'home', depth: 0 }
}

// A focused flow covers the tab bar, as a full-screen cover does natively: onboarding has one way forward and Back.
export function showsTabBar(pathname: string) {
  return pathname.split('/').filter(Boolean)[0] !== 'onboarding'
}

// A tab button tapped while its own tab is showing. At the root it scrolls to the top; deeper, it pops to the root
// (both are UITabBarController's behaviour).
export function tabTapAction(current: Place, tapped: Tab): 'scroll-top' | 'pop-to-root' | 'switch' {
  if (current.tab !== tapped) return 'switch'
  return current.depth === 0 ? 'scroll-top' : 'pop-to-root'
}
