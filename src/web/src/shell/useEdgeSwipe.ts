import { useRef, type PointerEvent, type RefObject } from 'react'
import { prefersReducedMotion } from '../motion/motion'
import { shouldGoBack, startsEdgeSwipe, swipeIntent, swipeOffset } from '../navigation/edgeSwipe'
import { navigateWithTransition } from '../navigation/transition'
import { isStandalone } from '../pwa/install'

type Sample = { x: number; t: number }

// MASTER 9, Gestures: from a pushed screen, a swipe from the leading edge drags the screen right and lets go into Back,
// as NavigationStack does. Only once installed: in a Safari tab the browser's own edge swipe already goes back, and two
// would fight. The screen follows the finger by writing its transform directly, so a drag re-renders nothing; on release
// it either finishes the pop from where the finger left it (data-nav="swipe" in transitions.css) or springs back. The
// back button still works: the swipe is never the only way.
export function useEdgeSwipe(screen: RefObject<HTMLElement | null>, depth: number, goBack: () => void) {
  const start = useRef<{ x: number; y: number } | null>(null)
  const intent = useRef<ReturnType<typeof swipeIntent>>('pending')
  const last = useRef<Sample[]>([])

  const place = (offset: number, animate: boolean) => {
    const element = screen.current
    if (!element) return
    element.style.setProperty('transition', animate && !prefersReducedMotion() ? 'transform var(--dur-base) var(--ease-spring)' : 'none')
    element.style.setProperty('transform', offset === 0 ? '' : `translateX(${offset}px)`)
    element.style.setProperty('box-shadow', offset === 0 ? '' : 'var(--shadow-float)')
  }

  const onPointerDown = (event: PointerEvent<HTMLElement>) => {
    const left = event.currentTarget.getBoundingClientRect().left
    if (event.button !== 0 || !startsEdgeSwipe(event.clientX - left, depth)) return
    event.currentTarget.setPointerCapture?.(event.pointerId)
    start.current = { x: event.clientX, y: event.clientY }
    intent.current = 'pending'
    last.current = [{ x: event.clientX, t: event.timeStamp }]
  }

  const onPointerMove = (event: PointerEvent<HTMLElement>) => {
    if (!start.current) return
    const dx = event.clientX - start.current.x
    if (intent.current === 'pending') intent.current = swipeIntent(dx, event.clientY - start.current.y)
    if (intent.current !== 'back') return
    const sample = { x: event.clientX, t: event.timeStamp }
    // The last tenth of a second is what the release speed is measured over.
    last.current = [...last.current.filter((one) => sample.t - one.t < 100), sample]
    place(swipeOffset(dx), false)
  }

  const onPointerUp = (event: PointerEvent<HTMLElement>) => {
    if (!start.current) return
    const distance = swipeOffset(event.clientX - start.current.x)
    const swiping = intent.current === 'back'
    start.current = null
    if (!swiping) return
    const [first] = last.current
    const velocity = first && event.timeStamp > first.t ? (event.clientX - first.x) / (event.timeStamp - first.t) : 0
    const width = screen.current?.getBoundingClientRect().width ?? 0

    if (event.type === 'pointercancel' || !shouldGoBack(distance, width, velocity)) {
      place(0, true)
      return
    }
    // The pop carries on from where the finger let go; the old screen's snapshot is taken with it still there.
    document.documentElement.style.setProperty('--swipe-from', `${distance}px`)
    navigateWithTransition('swipe', () => {
      place(0, false)
      goBack()
    })
  }

  return { enabled: depth > 0 && isStandalone(), onPointerDown, onPointerMove, onPointerUp, onPointerCancel: onPointerUp }
}
