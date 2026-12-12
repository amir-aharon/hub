import { useState, type FormEvent } from 'react'
import { supabase } from '../lib/supabase'
import { Button, Card, ErrorNote, Input } from '../ui'

/** Set or change the account password, so the home-screen app can sign in without email. */
export function AccountSection() {
  const [password, setPassword] = useState('')
  const [saving, setSaving] = useState(false)
  const [saved, setSaved] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (password.length < 8) {
      setError('Use at least 8 characters.')
      return
    }
    setSaving(true)
    setError(null)
    const { error } = await supabase.auth.updateUser({ password })
    setSaving(false)
    if (error) setError(error.message)
    else {
      setSaved(true)
      setPassword('')
    }
  }

  return (
    <Card title="Account">
      <form onSubmit={submit} className="space-y-3">
        <p className="text-sm text-zinc-400">
          Set a password to sign in on the iPhone home-screen app without email.
        </p>
        
        <Input
          type="password"
          autoComplete="new-password"
          placeholder="New password"
          aria-label="New password"
          value={password}
          onChange={(e) => {
            setPassword(e.target.value)
            setSaved(false)
          }}
        />
        <Button type="submit" variant="primary" size="sm" disabled={saving || !password}>
          {saving ? 'Saving…' : 'Set password'}
        </Button>
        {saved && <p className="text-sm text-emerald-400">Password set.</p>}
        <ErrorNote error={error} />
      </form>
    </Card>
  )
}
