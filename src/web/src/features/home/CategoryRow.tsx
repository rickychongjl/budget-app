import { Check, CircleAlert, Gauge, TrendingUp, TriangleAlert } from 'lucide-react'
import type { CategoryRollup } from '../../api/types'
import { formatMoney } from '../../format/money'
import { PushLink } from '../../navigation/PushLink'
import { categoryIcon } from '../../ui/categoryIcons'
import { IconChip } from '../../ui/IconChip'
import { ProgressBar } from '../../ui/ProgressBar'
import { isFresh, useLastSaved } from '../transactions/lastSaved'
import styles from './CategoryRow.module.css'
import { categoryStatus } from './categoryStatus'

const STATUS_ICONS = { 'triangle-alert': TriangleAlert, 'circle-alert': CircleAlert, check: Check, 'trending-up': TrendingUp, gauge: Gauge }

type Props = {
  row: CategoryRollup
  currency: string
  // Where a tap goes: Activity, filtered to this category in this cycle.
  to: string
  // How far through the cycle today is, for the current cycle only: draws the today line and allows "ahead of pace".
  today?: number
}

// MASTER 9, "Category row". Home and cycle detail are lists of these; there is no chart.
export function CategoryRow({ row, currency, to, today }: Props) {
  const status = categoryStatus(row, currency, today)
  const StatusIcon = status.icon && STATUS_ICONS[status.icon]
  const actual = formatMoney(row.actual, currency)
  const budgeted = formatMoney(row.budgeted, currency)
  // Where the money just went: tinted for a moment while its bar eases to the new length.
  const saved = useLastSaved()
  const landed = isFresh(saved, row.categoryId)

  return (
    <li>
      {/* The whole row is the link. No chevron (MASTER 9): every category row is tappable, so it would say nothing. */}
      <PushLink key={landed ? saved?.at : undefined} to={to} className={`${styles.row} ${landed ? styles.landed : ''}`}>
      <IconChip icon={categoryIcon(row.icon)} colour={row.colour} />
      <div className={styles.body}>
        <div className={styles.top}>
          <h3 className={styles.name}>{row.name}</h3>
          <span className={`${styles.amount} num`}>
            {actual} / {budgeted}
          </span>
        </div>
        <ProgressBar
          value={row.percentUsed === null ? null : row.percentUsed / 100}
          tone={status.tone}
          label={`${row.name}: ${actual} of ${budgeted}, ${status.word}`}
          // A bill paid in one go has no pace, so where today falls says nothing about it.
          today={row.type === 'Debit' && !row.spreadEvenly ? undefined : today}
        />
        <p className={`${styles.status} ${styles[status.tone]} num`}>
          {StatusIcon && <StatusIcon aria-hidden="true" className={styles.statusIcon} />}
          {status.word}
        </p>
      </div>
      </PushLink>
    </li>
  )
}
