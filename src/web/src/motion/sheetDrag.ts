// When a sheet dragged down by its handle should close (MASTER 9, Bottom sheet). Pure, so the rule is tested here and
// ports as-is; natively, .sheet does this itself.

// Past this share of its height it closes, however slowly it was dragged.
export const DISMISS_SHARE = 0.3
// A flick: released while still moving down this fast (px per ms) closes it from a short drag.
export const FLICK_SPEED = 0.5
// Below this a release is a tap or a wobble, not a flick.
const MIN_FLICK_DISTANCE = 12

export function shouldDismiss(distance: number, height: number, velocity: number) {
  if (distance <= 0) return false
  if (distance >= height * DISMISS_SHARE) return true
  return velocity >= FLICK_SPEED && distance >= MIN_FLICK_DISTANCE
}

// Dragging up past where it rests: it gives a little, then stops, so the sheet feels attached rather than stuck.
export function dragOffset(delta: number) {
  return delta >= 0 ? delta : -Math.min(12, Math.sqrt(-delta) * 2)
}
