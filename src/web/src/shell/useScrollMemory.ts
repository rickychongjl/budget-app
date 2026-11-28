import { useEffect, useLayoutEffect, useRef, type RefObject } from 'react'
import { useLocation } from 'react-router'

// MASTER 9: each tab keeps its own scroll position. The shell has one scrolling <main> for every screen, so without this
// a screen opens wherever the last one was left. Positions are kept per path and query: a new screen starts at the top,
// and coming back (a tab, or Back) finds the list where you left it. In memory only, like a native tab's stack.
export function useScrollMemory(scroller: RefObject<HTMLElement | null>) {
  const { pathname, search } = useLocation()
  const key = pathname + search
  const positions = useRef(new Map<string, number>())
  const current = useRef(key)

  useEffect(() => {
    const element = scroller.current
    if (!element) return
    const remember = () => positions.current.set(current.current, element.scrollTop)
    element.addEventListener('scroll', remember, { passive: true })
    return () => element.removeEventListener('scroll', remember)
  }, [scroller])

  // Before paint, so the new screen never shows a frame at the old one's position.
  useLayoutEffect(() => {
    current.current = key
    const element = scroller.current
    element?.scrollTo?.({ top: positions.current.get(key) ?? 0 })
  }, [key, scroller])
}
