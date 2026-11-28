import { useRef, type PointerEvent, type RefObject } from 'react'
import { dragOffset, shouldDismiss } from '../motion/sheetDrag'
import { prefersReducedMotion, tokenMs } from '../motion/motion'

type Sample = { y: number; t: number }

// Drag a sheet down by its handle and header to close it (MASTER 9). The sheet follows the finger 1:1 and is moved by
// writing its transform directly, so a drag re-renders nothing. On release it either closes, through the owner's
// onClose (which plays the exit from where the finger left it), or springs back. The Close button, the scrim and
// Escape still work: a drag is never the only way.
export function useSheetDrag(sheet: RefObject<HTMLDialogElement | null>, onClose: () => void) {
  const start = useRef<Sample | null>(null)
  const last = useRef<Sample[]>([])

  const move = (offset: number, animate: boolean) => {
    const element = sheet.current
    if (!element) return
    element.style.setProperty('transition', animate && !prefersReducedMotion() ? 'transform var(--dur-base) var(--ease-spring)' : 'none')
    element.style.setProperty('transform', offset === 0 ? '' : `translateY(${offset}px)`)
  }

  const onPointerDown = (event: PointerEvent<HTMLElement>) => {
    // The Close button is a button, not a place to start a drag.
    if (event.button !== 0 || (event.target as HTMLElement).closest('button')) return
    event.currentTarget.setPointerCapture?.(event.pointerId)
    start.current = { y: event.clientY, t: event.timeStamp }
    last.current = [start.current]
  }

  const onPointerMove = (event: PointerEvent<HTMLElement>) => {
    if (!start.current) return
    const sample = { y: event.clientY, t: event.timeStamp }
    // The last tenth of a second is what the release speed is measured over.
    last.current = [...last.current.filter((one) => sample.t - one.t < 100), sample]
    move(dragOffset(sample.y - start.current.y), false)
  }

  const onPointerUp = (event: PointerEvent<HTMLElement>) => {
    if (!start.current) return
    const distance = event.clientY - start.current.y
    const [first] = last.current
    const velocity = first && event.timeStamp > first.t ? (event.clientY - first.y) / (event.timeStamp - first.t) : 0
    start.current = null
    const height = sheet.current?.getBoundingClientRect().height ?? 0

    if (!shouldDismiss(distance, height, velocity)) {
      move(0, true)
      return
    }
    onClose()
    // The owner may refuse (a request in flight): if the sheet is still here and not leaving, it springs back.
    setTimeout(() => {
      const element = sheet.current
      if (element?.isConnected && !element.dataset.closing) move(0, true)
    }, tokenMs('--dur-press'))
  }

  return { onPointerDown, onPointerMove, onPointerUp, onPointerCancel: onPointerUp }
}
