// The edge swipe back on a pushed screen (MASTER 9, Gestures). Pure, so the rule is tested here and ports as-is;
// natively, NavigationStack's interactive pop does all of this itself.

// A swipe counts only when it starts this close to the leading edge, as UINavigationController's does.
export const EDGE_WIDTH = 24
// Past this share of the screen's width it goes back, however slowly it was dragged.
export const BACK_SHARE = 1 / 3
// A flick: released while still moving right this fast (px per ms) goes back from a short drag.
export const FLICK_SPEED = 0.5
const MIN_FLICK_DISTANCE = 16
// Below this the finger has not said which way it is going yet.
const DECIDE_DISTANCE = 8

// Only from a pushed screen: a tab's root has nowhere to go back to.
export function startsEdgeSwipe(x: number, depth: number) {
  return depth > 0 && x >= 0 && x <= EDGE_WIDTH
}

// 'pending' until the finger has moved far enough to tell; 'back' when it is going right more than up or down; otherwise
// it is a scroll, and the swipe lets go.
export function swipeIntent(dx: number, dy: number): 'pending' | 'back' | 'scroll' {
  if (Math.hypot(dx, dy) < DECIDE_DISTANCE) return 'pending'
  return dx > 0 && dx > Math.abs(dy) ? 'back' : 'scroll'
}

export function shouldGoBack(distance: number, width: number, velocity: number) {
  if (distance <= 0) return false
  if (distance >= width * BACK_SHARE) return true
  return velocity >= FLICK_SPEED && distance >= MIN_FLICK_DISTANCE
}

// The screen follows the finger to the right and never past its resting place to the left.
export function swipeOffset(dx: number) {
  return Math.max(0, dx)
}
