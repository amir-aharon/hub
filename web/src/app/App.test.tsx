import { describe, expect, it, vi, beforeEach } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'

const getSession = vi.fn()

vi.mock('../lib/supabase', () => ({
  supabaseConfigured: true,
  supabase: {
    auth: {
      getSession: () => getSession(),
      onAuthStateChange: () => ({ data: { subscription: { unsubscribe: () => {} } } }),
    },
  },
  nutrition: vi.fn(),
  core: vi.fn(),
}))

// The tab screens fetch data; stub them so this test only covers the shell.
vi.mock('../modules/nutrition/day/DayView', () => ({
  DayView: ({ date }: { date?: string }) => <div>today screen{date ? ` ${date}` : ''}</div>,
}))
vi.mock('../modules/nutrition/progress/Progress', () => ({ Progress: () => <div>progress screen</div> }))
vi.mock('../modules/nutrition/plan/Plan', () => ({
  default: () => <div>plan screen</div>,
  PlanList: () => <div>plan list</div>,
}))
vi.mock('../modules/drums/DrumsRoutes', () => ({ default: () => <div>drums screen</div> }))

import App from './App'

function renderApp(path = '/') {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <App />
    </MemoryRouter>,
  )
}

describe('App', () => {
  beforeEach(() => {
    getSession.mockReset()
    localStorage.clear()
  })

  it('shows password login without a session, with the email link as fallback', async () => {
    getSession.mockResolvedValue({ data: { session: null } })
    renderApp()
    expect(await screen.findByLabelText('Email')).toBeInTheDocument()
    expect(screen.getByLabelText('Password')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Sign in' })).toBeInTheDocument()
    screen.getByRole('button', { name: 'Email me a sign-in link instead' }).click()
    expect(await screen.findByRole('button', { name: 'Send magic link' })).toBeInTheDocument()
  })

  it('shows the Today, Progress and Plan tabs, in that order, with a session', async () => {
    getSession.mockResolvedValue({ data: { session: { user: { id: 'u1' } } } })
    renderApp()
    expect(await screen.findByRole('link', { name: 'Today' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Progress' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Plan' })).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'Edit' })).not.toBeInTheDocument()
    expect(screen.getAllByRole('link').map((l) => l.textContent)).toEqual(['Today', 'Progress', 'Plan'])
    expect(screen.getByText('today screen')).toBeInTheDocument()
    expect(screen.queryByLabelText('Email')).not.toBeInTheDocument()
  })

  describe('module navigation', () => {
    const signedIn = () => getSession.mockResolvedValue({ data: { session: { user: { id: 'u1' } } } })

    it('/ opens the last used module', async () => {
      signedIn()
      localStorage.setItem('hub.lastModule', 'drums')
      renderApp('/')
      expect(await screen.findByText('drums screen')).toBeInTheDocument()
      expect(screen.getByRole('link', { name: 'Home' })).toBeInTheDocument()
      expect(screen.getByRole('link', { name: 'Year' })).toBeInTheDocument()
    })

    it('/progress redirects to /nutrition/progress', async () => {
      signedIn()
      renderApp('/progress')
      expect(await screen.findByText('progress screen')).toBeInTheDocument()
    })

    it('/edit redirects to /nutrition/plan', async () => {
      signedIn()
      renderApp('/edit')
      expect(await screen.findByText('plan screen')).toBeInTheDocument()
    })

    it('/nutrition/edit redirects to /nutrition/plan', async () => {
      signedIn()
      renderApp('/nutrition/edit')
      expect(await screen.findByText('plan screen')).toBeInTheDocument()
      expect(screen.getByRole('link', { name: 'Plan' })).toHaveAttribute('aria-current', 'page')
    })

    it('/nutrition/plan opens Plan', async () => {
      signedIn()
      renderApp('/nutrition/plan')
      expect(await screen.findByText('plan screen')).toBeInTheDocument()
    })

    it('a past day route renders the day view with its date', async () => {
      signedIn()
      renderApp('/nutrition/day/2026-03-10')
      expect(await screen.findByText('today screen 2026-03-10')).toBeInTheDocument()
    })

    it('an unknown nutrition path falls back to Today', async () => {
      signedIn()
      renderApp('/nutrition/nope')
      expect(await screen.findByText('today screen')).toBeInTheDocument()
    })

    it('the tabs move between Today, Progress and Plan', async () => {
      signedIn()
      const user = userEvent.setup()
      renderApp('/nutrition')
      await screen.findByText('today screen')
      await user.click(screen.getByRole('link', { name: 'Progress' }))
      expect(await screen.findByText('progress screen')).toBeInTheDocument()
      await user.click(screen.getByRole('link', { name: 'Plan' }))
      expect(await screen.findByText('plan screen')).toBeInTheDocument()
      await user.click(screen.getByRole('link', { name: 'Today' }))
      expect(await screen.findByText('today screen')).toBeInTheDocument()
    })

    it('the switcher changes module, tab bar, and remembers it', async () => {
      signedIn()
      const user = userEvent.setup()
      renderApp('/nutrition')
      expect(await screen.findByText('today screen')).toBeInTheDocument()
      await user.click(screen.getByRole('tab', { name: 'Drums' }))
      expect(await screen.findByText('drums screen')).toBeInTheDocument()
      expect(screen.getByRole('tab', { name: 'Drums' })).toHaveAttribute('aria-selected', 'true')
      expect(screen.queryByRole('link', { name: 'Progress' })).not.toBeInTheDocument()
      expect(localStorage.getItem('hub.lastModule')).toBe('drums')
    })
  })
})
