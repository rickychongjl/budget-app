import { CircleAlert, X } from 'lucide-react'
import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'
import { exitMs } from '../motion/motion'
import styles from './Toast.module.css'
import { ToastContext, type ToastOptions } from './useToast'

const LIFETIME_MS = 4000

// One at a time: a new toast replaces the one showing. The live region is always in the page and only its content
// changes, which is what makes a screen reader announce it.
export function ToastProvider({ children }: { children: ReactNode }) {
  const [toast, setToast] = useState<ToastOptions | null>(null)
  // The toast that was just dismissed, kept for --dur-exit while it sinks away (MASTER 7). A new toast replaces it at once.
  const [leaving, setLeaving] = useState<ToastOptions | null>(null)
  const dismiss = useCallback(() => {
    setToast((now) => {
      if (now && exitMs() > 0) setLeaving(now)
      return null
    })
  }, [])
  const context = useMemo(() => ({ show: setToast }), [])

  useEffect(() => {
    if (toast && toast.tone !== 'error' && !toast.sticky) {
      const timer = setTimeout(dismiss, LIFETIME_MS)
      return () => clearTimeout(timer)
    }
  }, [toast, dismiss])

  useEffect(() => {
    if (!leaving) return
    const timer = setTimeout(() => setLeaving(null), exitMs())
    return () => clearTimeout(timer)
  }, [leaving])

  const shown = toast ?? leaving

  return (
    <ToastContext value={context}>
      {children}
      <div role="status" aria-live="polite" className={styles.region}>
        {shown && (
          <div className={`${styles.toast} ${shown.tone === 'error' ? styles.error : ''} ${toast ? '' : styles.leaving}`} inert={!toast}>
            {shown.tone === 'error' && <CircleAlert aria-hidden="true" className={styles.icon} />}
            <span className={styles.message}>{shown.message}</span>
            {shown.action && (
              <button
                type="button"
                className={styles.action}
                onClick={() => {
                  const { onAction } = shown.action as { onAction: () => void }
                  dismiss()
                  onAction()
                }}
              >
                {shown.action.label}
              </button>
            )}
            {(shown.tone === 'error' || shown.sticky) && (
              <button type="button" className={styles.dismiss} aria-label="Dismiss" onClick={dismiss}>
                <X aria-hidden="true" />
              </button>
            )}
          </div>
        )}
      </div>
    </ToastContext>
  )
}
