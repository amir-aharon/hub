import { useEffect } from 'react'
import { MotionConfig } from 'motion/react'
import { NavLink, Navigate, Route, Routes, useLocation, useNavigate } from 'react-router-dom'
import NutritionRoutes from '../modules/nutrition/NutritionRoutes'
import { useWide } from '../ui/useWide'
import { MotionKitProvider } from '../ui/motion'
import DrumsRoutes from '../modules/drums/DrumsRoutes'
import { MODULES, lastModule, moduleForPath, rememberModule } from './modules'

function HomeRedirect() {
  const id = lastModule()
  const m = MODULES.find((x) => x.id === id) ?? MODULES[0]
  return <Navigate to={m.base} replace />
}

export function Shell() {
  const location = useLocation()
  const navigate = useNavigate()
  const current = moduleForPath(location.pathname)
  const wide = useWide()
  const fullWidth = current?.id === 'nutrition' && wide

  useEffect(() => {
    if (current) rememberModule(current.id)
  }, [current])

  return (
    <MotionConfig reducedMotion="user">
      <MotionKitProvider tabBar={!!current && !fullWidth}>
        <div data-recede className={`mx-auto flex min-h-dvh flex-col ${fullWidth ? 'max-w-[1200px]' : 'max-w-xl'}`}>
          <header className="sticky top-0 z-10 border-b-[0.5px] border-white/[0.14] bg-[rgba(22,22,24,.72)] backdrop-blur-xl backdrop-saturate-[1.8] reduced-transparency:bg-[#1C1C1E] px-4 pb-2 pt-[max(0.5rem,env(safe-area-inset-top))]">
            <div role="tablist" aria-label="Module" className="mx-auto flex w-fit rounded-xl bg-[rgba(120,120,128,.24)] p-0.5 text-sm">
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
                    className={`rounded-lg px-4 py-1 font-medium ${active ? 'bg-[#636366] text-zinc-50' : 'text-zinc-400'}`}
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
              <Route path="/nutrition/*" element={<NutritionRoutes />} />
              <Route path="/drums/*" element={<DrumsRoutes />} />
              {/* Old nutrition URLs, kept working for saved links. */}
              <Route path="/progress" element={<Navigate to="/nutrition/progress" replace />} />
              <Route path="/edit" element={<Navigate to="/nutrition/plan" replace />} />
              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </main>
          {current && !fullWidth && (
            <nav data-recede-pin className="fixed inset-x-0 bottom-0 z-10 border-t-[0.5px] border-white/[0.14] bg-[rgba(22,22,24,.72)] pb-[env(safe-area-inset-bottom)] backdrop-blur-2xl backdrop-saturate-[1.8] reduced-transparency:bg-[#1C1C1E]">
              <div className="mx-auto flex max-w-xl">
                {current.tabs.map((t) => (
                  <NavLink
                    key={t.to}
                    to={t.to}
                    end={t.to === current.base}
                    className={({ isActive }) =>
                      `flex flex-1 flex-col items-center gap-0.5 py-2.5 text-xs font-medium ${
                        isActive ? 'text-[#30D158]' : 'text-zinc-500'
                      }`
                    }
                  >
                    {t.iconInner ? (
                      <svg viewBox="0 0 28 28" className="h-7 w-7" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden dangerouslySetInnerHTML={{ __html: t.iconInner }} />
                    ) : (
                      <svg viewBox="0 0 24 24" className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                        <path d={t.icon} />
                      </svg>
                    )}
                    {t.label}
                  </NavLink>
                ))}
              </div>
            </nav>
          )}
        </div>
      </MotionKitProvider>
    </MotionConfig>
  )
}
