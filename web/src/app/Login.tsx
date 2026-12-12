import { useState, type FormEvent } from 'react'
import { supabase } from '../lib/supabase'
import { Button, ErrorNote, Input } from '../ui'

// Password is the default: the iPhone home-screen app has its own storage, so an email
// link (which opens in Safari) never signs the app itself in. The link stays as a fallback.
export function Login() {
  const [mode, setMode] = useState<'password' | 'link'>('password')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [sent, setSent] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function submitPassword(e: FormEvent) {
    e.preventDefault()
    setBusy(true)
    setError(null)
    const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password })
    setBusy(false)
    if (error) setError(error.message)
  }

  async function submitLink(e: FormEvent) {
    e.preventDefault()
    setBusy(true)
    setError(null)
    const { error } = await supabase.auth.signInWithOtp({
      email: email.trim(),
      options: { emailRedirectTo: window.location.origin, shouldCreateUser: false },
    })
    setBusy(false)
    if (error) setError(error.message)
    else setSent(true)
  }

  const emailField = (
    <>
      <label className="block text-sm text-zinc-400" htmlFor="email">
        Email
      </label>
      <Input
        id="email"
        type="email"
        autoComplete="username"
        required
        placeholder="you@example.com"
        value={email}
        onChange={(e) => setEmail(e.target.value)}
      />
    </>
  )

  return (
    <div className="mx-auto flex min-h-dvh max-w-md flex-col justify-center px-6">
      <div className="mb-8 flex items-center gap-3">
        <img src="/icon-192.png" alt="" className="h-10 w-10 rounded-xl" />
        <h1 className="text-2xl font-semibold text-zinc-50">Hub</h1>
      </div>
      {mode === 'password' ? (
        <form onSubmit={submitPassword} className="space-y-3">
          {emailField}
          <label className="block text-sm text-zinc-400" htmlFor="password">
            Password
          </label>
          <Input
            id="password"
            type="password"
            autoComplete="current-password"
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
          <Button type="submit" variant="primary" className="w-full" disabled={busy || !email || !password}>
            {busy ? 'Signing in…' : 'Sign in'}
          </Button>
          <ErrorNote error={error} />
          <Button type="button" variant="ghost" size="sm" onClick={() => { setMode('link'); setError(null) }}>
            Email me a sign-in link instead
          </Button>
        </form>
      ) : sent ? (
        <div className="space-y-2 text-zinc-300">
          <p className="text-lg text-zinc-50">Check your email.</p>
          <p className="text-sm text-zinc-400">
            A sign-in link was sent to {email}. It opens in Safari, so it won't sign in the home-screen app.
          </p>
          <Button variant="ghost" size="sm" onClick={() => setSent(false)}>
            Use a different email
          </Button>
        </div>
      ) : (
        <form onSubmit={submitLink} className="space-y-3">
          {emailField}
          <Button type="submit" variant="primary" className="w-full" disabled={busy || !email}>
            {busy ? 'Sending…' : 'Send magic link'}
          </Button>
          <ErrorNote error={error} />
          <Button type="button" variant="ghost" size="sm" onClick={() => { setMode('password'); setError(null) }}>
            Sign in with password
          </Button>
        </form>
      )}
    </div>
  )
}
