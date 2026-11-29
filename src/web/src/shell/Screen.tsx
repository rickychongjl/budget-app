import { ArrowLeft } from 'lucide-react'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { useAppNavigate } from '../navigation/useAppNavigate'
import { BrandMark } from '../ui/BrandMark'
import styles from './Screen.module.css'

type Props = {
  // The screen's one h1.
  title: string
  // At most one action, on the right (MASTER 9).
  action?: ReactNode
  // A screen reached from another one, not from a tab: it gets a Back button, so the edge swipe is not the only way.
  back?: boolean
  children: ReactNode
}

// Every routed page wraps itself in this: the top bar, then the content that scrolls under it.
// MASTER 9, App shell: a tab's root (no Back) opens with a large title under a bar that holds only the mark. As the
// large title scrolls under the bar, the title fades into the bar and the bar gains its hairline, as a NavigationStack's
// .large title display mode does. A pushed screen has the compact bar from the start.
export function Screen({ title, action, back = false, children }: Props) {
  const navigate = useAppNavigate()
  const large = !back
  const heading = useRef<HTMLHeadingElement>(null)
  const bar = useRef<HTMLElement>(null)
  const [collapsed, setCollapsed] = useState(false)

  useEffect(() => {
    const element = heading.current
    if (!large || !element || typeof IntersectionObserver === 'undefined') return
    // Watched against the scrolling <main>, less the bar: the title is gone once all of it is under the bar.
    const observer = new IntersectionObserver(([entry]) => setCollapsed(!entry.isIntersecting), {
      root: element.closest('main'),
      rootMargin: `-${bar.current?.offsetHeight ?? 0}px 0px 0px 0px`,
    })
    observer.observe(element)
    return () => observer.disconnect()
  }, [large])

  return (
    <>
      <header ref={bar} className={`${styles.topBar} ${large ? styles.largeBar : ''}`} data-collapsed={large ? collapsed : undefined}>
        {back && (
          <button type="button" className={styles.back} aria-label="Back" onClick={() => navigate(-1)}>
            <ArrowLeft aria-hidden="true" />
          </button>
        )}
        <BrandMark />
        {large ? (
          // The same words as the h1 below, said once: this copy is only for the eye.
          <p aria-hidden="true" className={`${styles.title} ${styles.barTitle}`}>
            {title}
          </p>
        ) : (
          <h1 className={styles.title}>{title}</h1>
        )}
        {action}
      </header>
      {large && (
        <h1 ref={heading} className={styles.largeTitle}>
          {title}
        </h1>
      )}
      <div className={styles.content}>{children}</div>
    </>
  )
}
