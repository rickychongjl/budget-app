import { X } from 'lucide-react'
import { useId, type ReactNode } from 'react'
import styles from './Sheet.module.css'
import { useModalDialog } from './useModalDialog'
import { useSheetDrag } from './useSheetDrag'

type Props = {
  open: boolean
  title: string
  onClose: () => void
  children: ReactNode
  // Sticky at the bottom, above the safe area: where the Save button goes.
  footer?: ReactNode
  // Playing its exit (motion/useExit): the owner has asked to close and will unmount it when the exit ends.
  closing?: boolean
}

// Dragged down by the handle and header only (MASTER 9, Gestures), so a drag never fights the body's own scrolling.
export function Sheet({ open, title, onClose, children, footer, closing = false }: Props) {
  const modal = useModalDialog(open, onClose)
  const titleId = useId()
  const drag = useSheetDrag(modal.ref, onClose)

  if (!open) {
    return null
  }

  return (
    <dialog {...modal} className={`${styles.sheet} ${closing ? styles.closing : ''}`} data-closing={closing || undefined} aria-labelledby={titleId}>
      <div className={styles.panel}>
        {/* The drag region: the handle and the header together, a target far bigger than the 4px handle. */}
        <div className={styles.grip} {...drag}>
          <div className={styles.handle} aria-hidden="true" />
          <header className={styles.header}>
            <h2 id={titleId} className={styles.title}>
              {title}
            </h2>
            <button type="button" className={styles.close} aria-label="Close" onClick={onClose}>
              <X aria-hidden="true" />
            </button>
          </header>
        </div>
        <div className={styles.body}>{children}</div>
        {footer && <footer className={styles.footer}>{footer}</footer>}
      </div>
    </dialog>
  )
}
