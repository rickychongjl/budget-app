// Motion helpers shared by the shell and the overlays. The durations live in tokens.css (MASTER 7) and are read from
// there, so CSS and script never disagree and a native port has one table to copy (docs/ios-native-mapping.md).

export function prefersReducedMotion() {
  return typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches
}

// A duration token ("--dur-exit") in milliseconds. 0 when the stylesheet is not loaded (unit tests), so nothing waits.
export function tokenMs(name: string) {
  const raw = getComputedStyle(document.documentElement).getPropertyValue(name).trim()
  const value = Number.parseFloat(raw)
  if (!Number.isFinite(value)) return 0
  return raw.endsWith('ms') ? value : raw.endsWith('s') ? value * 1000 : value
}

// How long an overlay takes to leave, or 0 when it should simply go.
export function exitMs() {
  return prefersReducedMotion() ? 0 : tokenMs('--dur-exit')
}
