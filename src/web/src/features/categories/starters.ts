import type { CategoryType } from '../../api/types'

// One-tap suggestions on onboarding's categories step (MASTER 9, Onboarding). A tap opens the category sheet already
// filled in, so the budget is still the user's own number. Each icon is in ui/categoryIcons.
export type Starter = { name: string; type: CategoryType; icon: string }

export const STARTERS: Starter[] = [
  { name: 'Rent', type: 'Debit', icon: 'house' },
  { name: 'Groceries', type: 'Debit', icon: 'shopping-cart' },
  { name: 'Eating out', type: 'Debit', icon: 'utensils' },
  { name: 'Transport', type: 'Debit', icon: 'bus' },
  { name: 'Bills', type: 'Debit', icon: 'zap' },
  { name: 'Phone and internet', type: 'Debit', icon: 'wifi' },
  { name: 'Fun', type: 'Debit', icon: 'sparkles' },
  { name: 'Salary', type: 'Credit', icon: 'banknote' },
]

// The ones the cycle does not have yet, by name, ignoring case and spaces.
export function startersFor(names: string[]): Starter[] {
  const have = new Set(names.map((name) => name.trim().toLowerCase()))
  return STARTERS.filter((starter) => !have.has(starter.name.toLowerCase()))
}
