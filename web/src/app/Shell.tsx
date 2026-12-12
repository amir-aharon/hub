import { lazy, Suspense, useEffect } from 'react'
import { NavLink, Navigate, Route, Routes, useLocation, useNavigate } from 'react-router-dom'
import { Loading } from '../ui'
import Today from '../modules/nutrition/Today'
import Edit from '../modules/nutrition/Edit'
import DrumsRoutes from '../modules/drums/DrumsRoutes'
import { MODULES, lastModule, moduleForPath, rememberModule } from './modules'

// Recharts is heavy; load it only when the Progress tab opens.
const Progress = lazy(() => import('../modules/nutrition/Progress'))

function HomeRedirect() {
  const id = lastModule()
  const m = MODULES.find((x) => x.id === id) ?? MODULES[0]
  return <Navigate to={m.base} replace />
}

export function Shell() {
  const location = useLocation()
  const navigate = useNavigate()
  const current = moduleForPath(location.pathname)

  useEffect(() => {
    if (current) rememberModule(current.id)
  }, [current])

  return (
    <div className="mx-auto flex min-h-dvh max-w-xl flex-col">
      <header className="sticky top-0 z-10 border-b border-zinc-900 bg-zinc-950/90 px-4 pb-2 pt-[max(0.5rem,env(safe-area-inset-top))] backdrop-blur">
        <div role="tablist" aria-label="Module" className="mx-auto flex w-fit rounded-xl bg-zinc-900 p-0.5 text-sm">
          {MODULES.map((m) => {
            const active = current?.id === m.id
            return (
              <button
                key={m.id}
                role="tab"
                aria-selected={active}
                onClick={() => {
                  rememberModule(m.id)
                  navigate(m.base)
                }}
                className={`rounded-lg px-4 py-1 font-medium ${active ? 'bg-zinc-700 text-zinc-50' : 'text-zinc-400'}`}
              >
                {m.label}
              </button>
            )
          })}
        </div>
      </header>
      <main className="flex-1 px-4 pb-28 pt-4">
        <Routes>
          <Route path="/" element={<HomeRedirect />} />
          <Route path="/nutrition" element={<Today />} />
          <Route path="/nutrition/progress" element={<Suspense fallback={<Loading />}><Progress /></Suspense>} />
          <Route path="/nutrition/edit" element={<Edit />} />
          <Route path="/drums/*" element={<DrumsRoutes />} />
          {/* Old nutrition URLs, kept working for saved links. */}
          <Route path="/progress" element={<Navigate to="/nutrition/progress" replace />} />
          <Route path="/edit" element={<Navigate to="/nutrition/edit" replace />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </main>
      {current && (
        <nav className="fixed inset-x-0 bottom-0 z-10 border-t border-zinc-800 bg-zinc-950/90 pb-[env(safe-area-inset-bottom)] backdrop-blur">
          <div className="mx-auto flex max-w-xl">
            {current.tabs.map((t) => (
              <NavLink
                key={t.to}
                to={t.to}
                end={t.to === current.base}
                className={({ isActive }) =>
                  `flex flex-1 flex-col items-center gap-0.5 py-2.5 text-xs font-medium ${
                    isActive ? 'text-emerald-400' : 'text-zinc-500'
                  }`
                }
              >
                <svg viewBox="0 0 24 24" className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                  <path d={t.icon} />
                </svg>
                {t.label}
              </NavLink>
            ))}
          </div>
        </nav>
      )}
    </div>
  )
}
