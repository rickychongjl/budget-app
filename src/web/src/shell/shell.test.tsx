import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router'
import { afterEach, describe, expect, test, vi } from 'vitest'
import { SessionContext } from '../features/auth/useSession'
import { server } from '../test/server'
import { ToastProvider } from '../ui/Toast'
import { AppShell } from './AppShell'
import { ConnectivityBanner } from './ConnectivityBanner'
import { Screen } from './Screen'

function Where() {
  return <p data-testid="where">{useLocation().pathname}</p>
}

const SESSION = {
  me: { id: 'u1', displayName: 'Demo', timeZone: 'Australia/Sydney', currency: 'AUD', isDemo: true, cycleLengthDays: 30 },
  signOut: async () => undefined,
}

function renderShell(path = '/') {
  // The Add sheet reads the current cycle; the shell does not care what it says.
  server.use(http.get('/api/cycles/current', () => HttpResponse.json({ status: 404, code: 'cycle.none' }, { status: 404 })))
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
    <ToastProvider>
    <SessionContext value={SESSION}>
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route element={<AppShell />}>
          <Route index element={<Screen title="Home"><Where /></Screen>} />
          <Route path="activity" element={<Screen title="Activity"><Where /></Screen>} />
          <Route path="cycles" element={<Screen title="Cycles"><Where /></Screen>} />
          <Route path="settings" element={<Screen title="Settings"><Where /></Screen>} />
          <Route path="settings/categories" element={<Screen title="Categories" back><Where /></Screen>} />
        </Route>
      </Routes>
    </MemoryRouter>
    </SessionContext>
    </ToastProvider>
    </QueryClientProvider>,
  )
  return within(screen.getByRole('navigation', { name: 'Main' }))
}

function setOnline(online: boolean) {
  vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(online)
  act(() => void window.dispatchEvent(new Event(online ? 'online' : 'offline')))
}

afterEach(() => setOnline(true))

describe('top bar', () => {
  test.each(['/', '/activity', '/cycles', '/settings'])('on %s it shows the app mark before the title', (path) => {
    renderShell(path)
    const bar = screen.getByRole('heading', { level: 1 }).parentElement!

    expect(bar.querySelector('img[src="/favicon.svg"]')).toHaveAttribute('alt', '')
  })
})

describe('tab bar', () => {
  test('has five tabs in order, Add in the middle', () => {
    renderShell()

    const names = [...screen.getByRole('navigation', { name: 'Main' }).querySelectorAll('a, button')].map((tab) => tab.getAttribute('aria-label') ?? tab.textContent)
    expect(names).toEqual(['Home', 'Activity', 'Add transaction', 'Cycles', 'Settings'])
  })

  test.each([
    ['/', 'Home'],
    ['/activity', 'Activity'],
    ['/cycles', 'Cycles'],
    ['/settings', 'Settings'],
  ])('on %s only %s is announced as current', (path, current) => {
    const tabs = renderShell(path)

    for (const tab of tabs.getAllByRole('link')) {
      if (tab.textContent === current) expect(tab).toHaveAttribute('aria-current', 'page')
      else expect(tab).not.toHaveAttribute('aria-current')
    }
    expect(tabs.getByRole('button', { name: 'Add transaction' })).not.toHaveAttribute('aria-current')
  })

  test('tapping a tab moves the current marker with it', async () => {
    const tabs = renderShell('/')

    await userEvent.click(tabs.getByRole('link', { name: 'Activity' }))

    expect(tabs.getByRole('link', { name: 'Activity' })).toHaveAttribute('aria-current', 'page')
    expect(tabs.getByRole('link', { name: 'Home' })).not.toHaveAttribute('aria-current')
    expect(screen.getByRole('heading', { level: 1, name: 'Activity' })).toBeInTheDocument()
  })

  test('Home carries the app mark, and its name is still only "Home"', () => {
    const tabs = renderShell()
    const home = tabs.getByRole('link', { name: 'Home' })

    expect(home.querySelector('img[src="/favicon.svg"]')).toHaveAttribute('alt', '')
  })

  test('Add opens the sheet over the current screen rather than navigating', async () => {
    const tabs = renderShell('/cycles')

    await userEvent.click(tabs.getByRole('button', { name: 'Add transaction' }))

    expect(screen.getByRole('dialog', { name: 'Add transaction' })).toBeInTheDocument()
    expect(screen.getByTestId('where')).toHaveTextContent('/cycles')
  })
})

test('a screen has one h1: its title in the top bar', () => {
  renderShell('/settings')

  expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1)
  expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Settings')
})

describe('connectivity banner', () => {
  test('says nothing when online with nothing waiting', () => {
    render(<ConnectivityBanner waiting={0} />)

    expect(screen.getByRole('status')).toBeEmptyDOMElement()
  })

  test('offline is information, not an error', () => {
    render(<ConnectivityBanner waiting={0} />)

    setOnline(false)

    expect(screen.getByRole('status')).toHaveTextContent("Offline. Changes will sync when you're back online.")
  })

  test.each([
    [1, '1 change waiting to sync.'],
    [3, '3 changes waiting to sync.'],
  ])('%i queued: "%s"', (waiting, text) => {
    render(<ConnectivityBanner waiting={waiting} />)

    expect(screen.getByRole('status')).toHaveTextContent(text)
  })

  test('offline with changes queued says both', () => {
    render(<ConnectivityBanner waiting={2} />)

    setOnline(false)

    expect(screen.getByRole('status')).toHaveTextContent('Offline. 2 changes waiting to sync.')
  })

  test('clears when the connection returns', () => {
    render(<ConnectivityBanner waiting={0} />)
    setOnline(false)

    setOnline(true)

    expect(screen.getByRole('status')).toBeEmptyDOMElement()
  })
})

describe('tapping the tab you are on (UITabBarController)', () => {
  test('from a pushed screen it pops back to the tab root', async () => {
    const tabs = renderShell('/settings/categories')

    await userEvent.click(tabs.getByRole('link', { name: 'Settings' }))

    expect(screen.getByTestId('where')).toHaveTextContent(/^\/settings$/)
  })

  test('at the root it stays put and scrolls to the top', async () => {
    const scrollTo = vi.fn()
    HTMLElement.prototype.scrollTo = scrollTo
    const tabs = renderShell('/cycles')
    scrollTo.mockClear()

    await userEvent.click(tabs.getByRole('link', { name: 'Cycles' }))

    expect(screen.getByTestId('where')).toHaveTextContent('/cycles')
    expect(scrollTo).toHaveBeenCalledWith({ top: 0, behavior: 'smooth' })
    delete (HTMLElement.prototype as Partial<HTMLElement>).scrollTo
  })

  test('each screen keeps its own scroll position', async () => {
    const scrollTo = vi.fn()
    HTMLElement.prototype.scrollTo = scrollTo
    const tabs = renderShell('/cycles')
    const main = screen.getByRole('main')
    main.scrollTop = 300
    main.dispatchEvent(new Event('scroll'))

    await userEvent.click(tabs.getByRole('link', { name: 'Settings' }))
    expect(scrollTo).toHaveBeenLastCalledWith({ top: 0 })
    await userEvent.click(tabs.getByRole('link', { name: 'Cycles' }))
    expect(scrollTo).toHaveBeenLastCalledWith({ top: 300 })
    delete (HTMLElement.prototype as Partial<HTMLElement>).scrollTo
  })
})
