import { flushSync } from 'react-dom'
import { prefersReducedMotion } from '../motion/motion'
import type { Direction } from './routes'

// Push and pop between screens (MASTER 7, "Screen transitions"), with the View Transitions API: the browser snapshots
// the old screen, React renders the new one synchronously inside the callback, and CSS in shell/transitions.css slides
// the two snapshots past each other. Only the routed screen moves (view-transition-name: screen); the tab bar holds
// still. Safari 18 and Chrome 111 have it; anywhere else, and under reduced motion, the screen just changes.
// The direction is put on <html> for the CSS to read, rather than as a transition type, which older Safari 18 lacks.

type StartViewTransition = (update: () => void) => { finished: Promise<void> }

export function navigateWithTransition(direction: Direction, update: () => void) {
  const start = (document as Document & { startViewTransition?: StartViewTransition }).startViewTransition?.bind(document)
  if (direction === 'none' || !start || prefersReducedMotion()) {
    update()
    return
  }

  const root = document.documentElement
  root.dataset.nav = direction
  const transition = start(() => flushSync(update))
  void transition.finished.finally(() => {
    if (root.dataset.nav === direction) delete root.dataset.nav
  })
}
