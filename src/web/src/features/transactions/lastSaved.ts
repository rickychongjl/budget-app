import { useSyncExternalStore } from 'react'

// The category the last save went into, so Home can show where the money landed (MASTER 9, Add-transaction sheet).
// In memory for this page only: a moment of feedback, not state. Natively this is a published value on the store.

type Saved = { categoryId: string; at: number }

let last: Saved | null = null
const listeners = new Set<() => void>()

export function markSaved(categoryId: string, at = Date.now()) {
  last = { categoryId, at }
  listeners.forEach((listener) => listener())
}

export function useLastSaved() {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
    () => last,
  )
}

// Fresh enough to show: a row that mounts long after the save (coming back to Home later) does not flash.
export function isFresh(saved: Saved | null, categoryId: string, now = Date.now(), windowMs = 3000) {
  return saved !== null && saved.categoryId === categoryId && now - saved.at < windowMs
}
