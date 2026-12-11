import { lazy, Suspense } from 'react'
import { NavLink, Navigate, Route, Routes } from 'react-router-dom'
import { Loading } from '../ui'
import Today from '../modules/nutrition/Today'
import Edit from '../modules/nutrition/Edit'

// Recharts is heavy; load it only when the Progress tab opens.
const Progress = lazy(() => import('../modules/nutrition/Progress'))

const tabs = [
  { to: '/', label: 'Today', icon: 'M12 3v2m0 14v2m9-9h-2M5 12H3m15.4-6.4-1.4 1.4M7 17l-1.4 1.4m12.8 0L17 17M7 7 5.6 5.6M16 12a4 4 0 1 1-8 0 4 4 0 0 1 8 0Z' },
  { to: '/progress', label: 'Progress', icon: 'M3 17l6-6 4 4 8-8M15 7h6v6' },
  { to: '/edit', label: 'Edit', icon: 'M4 20h4L19 9l-4-4L4 16v4Zm9-13 4 4' },
]

export function Shell() {
  return (
    <div className="mx-auto flex min-h-dvh max-w-xl flex-col">
      <main className="flex-1 px-4 pb-28 pt-[max(1rem,env(safe-area-inset-top))]">
        <Routes>
          <Route path="/" element={<Today />} />
          <Route path="/progress" element={<Suspense fallback={<Loading />}><Progress /></Suspense>} />
          <Route path="/edit" element={<Edit />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </main>
      <nav className="fixed inset-x-0 bottom-0 z-10 border-t border-zinc-800 bg-zinc-950/90 pb-[env(safe-area-inset-bottom)] backdrop-blur">
        <div className="mx-auto flex max-w-xl">
          {tabs.map((t) => (
            <NavLink
              key={t.to}
              to={t.to}
              end={t.to === '/'}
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
    </div>
  )
}
