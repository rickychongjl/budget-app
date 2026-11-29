import type { CategoryRollup, CycleRollup } from '../../api/types'

// The numbers behind Home's cycle overview (MASTER 9, "Cycle header"), with no React and no formatting, so a native
// client ports it line for line (docs/ios-native-mapping.md). The component only formats and draws them.

export type OverviewTab = 'spending' | 'income'

export type Overview = {
  budgeted: number
  actual: number
  remaining: number
  // The cycle's totals as if they were one category, so they take the same status rules as a row (categoryStatus).
  asCategory: CategoryRollup
  tiles: { label: string; value: { money: number } | { text: string } }[]
}

const cents = (amount: number) => Math.round(amount * 100) / 100

// daysLeft counts today: on the last day there is still one day to spend in.
export function cycleOverview(rollup: CycleRollup, tab: OverviewTab, daysLeft: number): Overview {
  const isSpending = tab === 'spending'
  const budgeted = isSpending ? rollup.debitsBudgeted : rollup.creditsBudgeted
  const actual = isSpending ? rollup.debitsActual : rollup.creditsActual
  const remaining = cents(budgeted - actual)

  // Over and Ahead are decided here only because the totals may include queued rows the server has not counted.
  // spreadEvenly is on because the totals are spending, not a bill (off would read "Paid" / "still due").
  const asCategory: CategoryRollup = {
    categoryId: '',
    name: '',
    icon: '',
    colour: '',
    type: isSpending ? 'Debit' : 'Credit',
    budgeted,
    actual,
    remaining,
    percentUsed: budgeted === 0 ? null : (actual / budgeted) * 100,
    status: actual > budgeted ? (isSpending ? 'Over' : 'Ahead') : 'OnTrack',
    spreadEvenly: true,
    autoPay: false,
  }

  const incomeRows = rollup.categories.filter((row) => row.type === 'Credit')
  const received = incomeRows.filter((row) => row.budgeted > 0 && row.actual >= row.budgeted).length

  const tiles: Overview['tiles'] = isSpending
    ? [
        { label: 'Left to spend', value: { money: remaining } },
        { label: 'Days left', value: { text: String(daysLeft) } },
        { label: 'Per day left', value: { money: Math.max(remaining, 0) / daysLeft } },
      ]
    : [
        { label: 'Still to come', value: { money: Math.max(remaining, 0) } },
        { label: 'Received', value: { text: `${received} of ${incomeRows.length}` } },
      ]

  return { budgeted, actual, remaining, asCategory, tiles }
}
