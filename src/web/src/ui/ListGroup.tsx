import { ChevronRight, LoaderCircle, type LucideIcon } from 'lucide-react'
import { useId, type ReactNode } from 'react'
import styles from './ListGroup.module.css'

// An inset grouped list (MASTER 9, Settings): a heading, one card of rows split by hairlines, and an optional footnote
// under the card. A Form section in the native app.
export function ListGroup({ title, footer, children }: { title: string; footer?: ReactNode; children: ReactNode }) {
  const headingId = useId()
  return (
    <section aria-labelledby={headingId} className={styles.group}>
      <h2 id={headingId} className={styles.heading}>
        {title}
      </h2>
      <div className={styles.card}>{children}</div>
      {footer && <div className={styles.footer}>{footer}</div>}
    </section>
  )
}

type RowProps = {
  label: string
  // Shown muted on the right, as an iOS value row shows its current value.
  value?: ReactNode
  icon?: LucideIcon
  // A row that does something is a real button. With navigates it shows a chevron, as a row that pushes or opens a sheet.
  onClick?: () => void
  navigates?: boolean
  tone?: 'default' | 'destructive'
  disabled?: boolean
  pending?: boolean
  id?: string
}

export function ListRow({ label, value, icon: Icon, onClick, navigates = false, tone = 'default', disabled, pending = false, id }: RowProps) {
  const Leading = pending ? LoaderCircle : Icon
  const content = (
    <>
      {Leading && <Leading aria-hidden="true" className={pending ? styles.spinner : styles.icon} />}
      <span className={styles.label}>{label}</span>
      {value !== undefined && <span className={styles.value}>{value}</span>}
      {navigates && <ChevronRight aria-hidden="true" className={styles.chevron} />}
    </>
  )

  if (!onClick) {
    return <div className={styles.row}>{content}</div>
  }

  return (
    <button
      type="button"
      id={id}
      className={`${styles.row} ${styles.tappable} ${tone === 'destructive' ? styles.destructive : ''}`}
      disabled={disabled || pending}
      aria-busy={pending || undefined}
      onClick={onClick}
    >
      {content}
    </button>
  )
}

// A row that holds its own control (the theme's segmented control), padded like the others.
export function ListItem({ children }: { children: ReactNode }) {
  return <div className={styles.item}>{children}</div>
}
