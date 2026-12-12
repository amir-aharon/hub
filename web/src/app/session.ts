import { createContext, useContext } from 'react'
import type { Session } from '@supabase/supabase-js'

export const SessionContext = createContext<Session | null>(null)

/** The signed-in session. Only used under <Shell>, where a session always exists. */
export function useSession(): Session {
  const s = useContext(SessionContext)
  if (!s) throw new Error('useSession outside a signed-in tree')
  return s
}
