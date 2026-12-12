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
vi.mock('../modules/nutrition/Today', () => ({ default: () => <div>today screen</div> }))
vi.mock('../modules/nutrition/Edit', () => ({ default: () => <div>edit screen</div> }))
vi.mock('../modules/nutrition/Progress', () => ({ default: () => <div>progress screen</div> }))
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

  it('shows the Today, Progress and Edit tabs with a session', async () => {
    getSession.mockResolvedValue({ data: { session: { user: { id: 'u1' } } } })
    renderApp()
    expect(await screen.findByRole('link', { name: 'Today' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Progress' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Edit' })).toBeInTheDocument()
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
