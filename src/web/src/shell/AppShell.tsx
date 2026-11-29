import { CalendarRange, Plus, ReceiptText, Settings } from 'lucide-react'
import { useRef, useState, type MouseEvent } from 'react'
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router'
import { AddTransactionSheet } from '../features/transactions/AddTransactionSheet'
import { ClosingBalancePrompt } from '../features/transactions/ClosingBalancePrompt'
import { prefersReducedMotion } from '../motion/motion'
import { placeOf, showsTabBar, tabTapAction, type Tab } from '../navigation/routes'
import { navigateWithTransition } from '../navigation/transition'
import { countWaiting, useOutbox } from '../offline/useOutbox'
import { BrandMark } from '../ui/BrandMark'
import styles from './AppShell.module.css'
import { ConnectivityBanner } from './ConnectivityBanner'
import { useEdgeSwipe } from './useEdgeSwipe'
import { useScrollMemory } from './useScrollMemory'

const tabClass = ({ isActive }: { isActive: boolean }) => (isActive ? `${styles.tab} ${styles.active}` : styles.tab)

// MASTER 9, "App shell": connectivity banner, the routed screen (its own top bar, then scrolling content), tab bar.
// Tabs behave as UITabBarController's do: each keeps its scroll position (useScrollMemory), and tapping the tab you are
// on scrolls it to the top, or pops back to its root from a pushed screen.
// ponytail: a tab remembers its scroll, not its stack. Switching away from Cycle detail and back lands on Cycles.
export function AppShell() {
  const [adding, setAdding] = useState(false)
  const waiting = countWaiting(useOutbox())
  const scroller = useRef<HTMLElement>(null)
  const location = useLocation()
  const navigate = useNavigate()
  useScrollMemory(scroller)
  const { enabled: swipeBack, ...edge } = useEdgeSwipe(scroller, placeOf(location.pathname, location.search).depth, () =>
    void navigate(-1),
  )

  // Tapping the tab that is showing. Switching tabs is the link's own job.
  const tapTab = (tab: Tab, root: string) => (event: MouseEvent) => {
    const action = tabTapAction(placeOf(location.pathname, location.search), tab)
    if (action === 'switch') return
    event.preventDefault()
    if (action === 'pop-to-root') {
      navigateWithTransition('pop', () => void navigate(root))
    } else {
      scroller.current?.scrollTo?.({ top: 0, behavior: prefersReducedMotion() ? 'auto' : 'smooth' })
    }
  }

  return (
    <div className={styles.shell}>
      <ConnectivityBanner waiting={waiting} />

      <main ref={scroller} className={styles.scroll}>
        <Outlet />
      </main>
      {/* The strip a swipe back starts from, over the screen's leading edge. Decorative: the back button is the named way. */}
      {swipeBack && <div aria-hidden="true" className={styles.edge} {...edge} />}

      {/* Hidden in a focused flow (onboarding), as a full-screen cover hides it natively. */}
      {showsTabBar(location.pathname) && (
        <nav aria-label="Main" className={styles.tabBar}>
          {/* NavLink sets aria-current="page" on the active tab. */}
          <NavLink to="/" end className={tabClass} onClick={tapTab('home', '/')}>
            {/* The app mark stands in for a house: Home is the app's front page. */}
            <span className={styles.mark}>
              <BrandMark />
            </span>
            Home
          </NavLink>
          <NavLink to="/activity" className={tabClass} onClick={tapTab('activity', '/activity')}>
            <ReceiptText aria-hidden="true" />
            Activity
          </NavLink>
          {/* Not a route: adding happens over whatever screen you are on. The one tab without a caption: the raised
              circle is the label, and the accessible name says what it does. */}
          <div className={styles.addCell}>
            <button type="button" className={styles.add} aria-label="Add transaction" onClick={() => setAdding(true)}>
              <Plus aria-hidden="true" />
            </button>
          </div>
          <NavLink to="/cycles" className={tabClass} onClick={tapTab('cycles', '/cycles')}>
            <CalendarRange aria-hidden="true" />
            Cycles
          </NavLink>
          <NavLink to="/settings" className={tabClass} onClick={tapTab('settings', '/settings')}>
            <Settings aria-hidden="true" />
            Settings
          </NavLink>
        </nav>
      )}

      <AddTransactionSheet open={adding} onClose={() => setAdding(false)} />
      <ClosingBalancePrompt />
    </div>
  )
}
