import { useEffect, useId, useState, type ReactNode } from 'react'
import { exitMs } from '../motion/motion'
import styles from './Dialog.module.css'
import { useModalDialog } from './useModalDialog'

type Props = {
  open: boolean
  title: string
  onClose: () => void
  // One or two sentences.
  children: ReactNode
  // Two buttons, the safe choice first (MASTER 9).
  actions?: ReactNode
}

// Confirmations only. Anything with a form in it is a Sheet.
export function Dialog({ open, title, onClose, children, actions }: Props) {
  // Owners keep a Dialog mounted and flip `open`, so it can play its own exit (MASTER 7) before it goes.
  const [wasOpen, setWasOpen] = useState(open)
  const [leaving, setLeaving] = useState(false)
  if (open !== wasOpen) {
    setWasOpen(open)
    setLeaving(!open && exitMs() > 0)
  }
  useEffect(() => {
    if (!leaving) return
    const timer = setTimeout(() => setLeaving(false), exitMs())
    return () => clearTimeout(timer)
  }, [leaving])

  const modal = useModalDialog(open || leaving, onClose)
  const titleId = useId()

  if (!open && !leaving) {
    return null
  }

  return (
    <dialog {...modal} className={`${styles.dialog} ${leaving ? styles.leaving : ''}`} aria-labelledby={titleId}>
      <div className={styles.panel}>
        <h2 id={titleId} className={styles.title}>
          {title}
        </h2>
        <div className={styles.body}>{children}</div>
        {actions && <div className={styles.actions}>{actions}</div>}
      </div>
    </dialog>
  )
}
