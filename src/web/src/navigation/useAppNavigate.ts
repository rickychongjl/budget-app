import { useCallback } from 'react'
import { useNavigate, type NavigateOptions } from 'react-router'
import type { Direction } from './routes'
import { navigateWithTransition } from './transition'

// navigate(), with the screen transition that says which way you went. Drilling in is a push and Back is a pop; anything
// else (a tab, a filter, a redirect) passes 'none' and just swaps.
export function useAppNavigate() {
  const navigate = useNavigate()
  return useCallback(
    (to: string | -1, { direction = to === -1 ? 'pop' : 'push', ...options }: NavigateOptions & { direction?: Direction } = {}) =>
      navigateWithTransition(direction, () => {
        void (to === -1 ? navigate(-1) : navigate(to, options))
      }),
    [navigate],
  )
}
