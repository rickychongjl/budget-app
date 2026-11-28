import { describe, expect, test } from 'vitest'
import type { CategoryRollup, CycleRollup } from '../../api/types'
import { cycleOverview } from './overview'

const income = (budgeted: number, actual: number): CategoryRollup => ({
  categoryId: `i${budgeted}`,
  name: 'Pay',
  icon: 'wallet',
  colour: 'blue',
  type: 'Credit',
  budgeted,
  actual,
  remaining: budgeted - actual,
  percentUsed: (actual / budgeted) * 100,
  status: 'OnTrack',
  spreadEvenly: true,
  autoPay: false,
})

const rollup: CycleRollup = {
  categories: [income(5000, 5000), income(200, 0)],
  debitsBudgeted: 2550,
  debitsActual: 2248.4,
  creditsBudgeted: 5200,
  creditsActual: 5000,
  net: 0,
  accrued: null,
}

describe('cycleOverview', () => {
  test('spending: left to spend, days left (today included), per day left', () => {
    const overview = cycleOverview(rollup, 'spending', 16)

    expect(overview.remaining).toBe(301.6)
    expect(overview.tiles).toEqual([
      { label: 'Left to spend', value: { money: 301.6 } },
      { label: 'Days left', value: { text: '16' } },
      { label: 'Per day left', value: { money: 301.6 / 16 } },
    ])
    expect(overview.asCategory).toMatchObject({ type: 'Debit', status: 'OnTrack', spreadEvenly: true })
  })

  test('spending over budget: per day left never goes below zero, and the totals read as Over', () => {
    const overview = cycleOverview({ ...rollup, debitsActual: 2600 }, 'spending', 5)

    expect(overview.tiles[2]).toEqual({ label: 'Per day left', value: { money: 0 } })
    expect(overview.asCategory.status).toBe('Over')
  })

  test('income: still to come, and how many income categories arrived in full', () => {
    const overview = cycleOverview(rollup, 'income', 16)

    expect(overview.tiles).toEqual([
      { label: 'Still to come', value: { money: 200 } },
      { label: 'Received', value: { text: '1 of 2' } },
    ])
  })
})
