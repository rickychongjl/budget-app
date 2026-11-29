import type { MouseEvent } from 'react'
import { Link, type LinkProps } from 'react-router'
import { useAppNavigate } from './useAppNavigate'

// A link that drills in: a category row, a cycle row. Still a real <a> with an href, so it opens in a new tab and reads
// as a link; a plain tap slides the next screen in (a NavigationLink in the native app).
export function PushLink({ to, onClick, ...props }: LinkProps & { to: string }) {
  const navigate = useAppNavigate()

  function click(event: MouseEvent<HTMLAnchorElement>) {
    onClick?.(event)
    if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
    event.preventDefault()
    navigate(to)
  }

  return <Link to={to} onClick={click} {...props} />
}
