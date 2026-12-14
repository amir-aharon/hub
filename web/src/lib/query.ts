// Shared query helpers for module data layers.
import { useCallback, useEffect, useRef, useState } from 'react'
import { core, supabase } from './supabase'


const REFETCH_EVENT = 'hub:refetch'
/** Makes every mounted query reload (for example after the Plan sheet saves on a laptop). */
export function refetchAll() {
  window.dispatchEvent(new Event(REFETCH_EVENT))
}

export type QueryState<T> = { data: T | null; loading: boolean; error: string | null; reload: () => void }

/** Runs `fn` on mount, on reload(), and when the app comes back to the foreground. */
export function useQuery<T>(fn: () => Promise<T>, deps: unknown[] = []): QueryState<T> {
  const [data, setData] = useState<T | null>(null)
  const [loading, setLoading] = useState(true)
  // An error belongs to the load (key) it came from; a new key never shows the old one.
  const [err, setErr] = useState<{ load: unknown; message: string } | null>(null)
  const fnRef = useRef(fn)
  fnRef.current = fn

  const load: () => () => void = useCallback(() => {
    let cancelled = false
    setLoading(true)
    fnRef
      .current()
      .then((d) => {
        if (!cancelled) {
          setData(d)
          setErr(null)
        }
      })
      .catch((e: unknown) => {
        if (!cancelled) setErr({ load, message: e instanceof Error ? e.message : String(e) })
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, deps)

  useEffect(() => {
    const cancel = load()
    const onVisible = () => {
      if (document.visibilityState === 'visible') load()
    }
    document.addEventListener('visibilitychange', onVisible)
    window.addEventListener(REFETCH_EVENT, onVisible)
    return () => {
      cancel()
      document.removeEventListener('visibilitychange', onVisible)
      window.removeEventListener(REFETCH_EVENT, onVisible)
    }
  }, [load])

  const error = err && err.load === load ? err.message : null
  return { data, loading, error, reload: () => void load() }
}

/** Throws a readable Error for a supabase-js error result. */
export function check<T>(res: { data: T; error: { message: string } | null }): T {
  if (res.error) throw new Error(res.error.message)
  return res.data
}

export async function userId(): Promise<string> {
  const { data } = await supabase.auth.getSession()
  const id = data.session?.user.id
  if (!id) throw new Error('not signed in')
  return id
}

/** The user's local "today" (core.local_today), never the browser clock. */
export async function fetchLocalToday(): Promise<string> {
  const day = check(await core().rpc('local_today', { p_user: await userId() }))
  return String(day)
}

