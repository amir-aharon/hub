// The site's modules: each has a base path and its own bottom tab bar.

export type ModuleId = 'nutrition' | 'drums'

/** `icon` is a 24-grid path; `iconInner` is raw SVG markup on a 28-grid (static, trusted constants). */
export type Tab = { to: string; label: string; icon?: string; iconInner?: string }

export type ModuleDef = { id: ModuleId; label: string; base: string; tabs: Tab[] }

export const MODULES: ModuleDef[] = [
  {
    id: 'nutrition',
    label: 'Nutrition',
    base: '/nutrition',
    tabs: [
      { to: '/nutrition', label: 'Today', iconInner: '<circle cx="14" cy="14" r="9.5"/><circle cx="14" cy="14" r="4.5"/>' },
      { to: '/nutrition/progress', label: 'Progress', iconInner: '<path d="M4 8l6.5 6 4.5-3.5L24 18"/><path d="M18 18h6v-6"/>' },
      { to: '/nutrition/plan', label: 'Plan', iconInner: '<path d="M6 8h16M6 14h16M6 20h16"/><circle cx="10" cy="8" r="2" fill="#000"/><circle cx="18" cy="14" r="2" fill="#000"/><circle cx="12" cy="20" r="2" fill="#000"/>' },
    ],
  },
  {
    id: 'drums',
    label: 'Drums',
    base: '/drums',
    tabs: [
      { to: '/drums', label: 'Today', iconInner: '<circle cx="14" cy="14" r="9.5"/><circle cx="14" cy="14" r="4.5"/>' },
      { to: '/drums/songs', label: 'Songs', iconInner: '<path d="M11 20.5V7l12-2.5v13"/><circle cx="7.5" cy="20.5" r="3.5"/><circle cx="19.5" cy="17.5" r="3.5"/>' },
      { to: '/drums/year', label: 'Year', iconInner: '<rect x="4.5" y="6" width="19" height="17.5" rx="3.5"/><path d="M4.5 12h19M10 3.5v4M18 3.5v4"/>' },
      { to: '/drums/skills', label: 'Skills', iconInner: '<path d="M6 8h16M6 14h16M6 20h16"/>' },
    ],
  },
]

const KEY = 'hub.lastModule'

export function lastModule(): ModuleId {
  try {
    const v = localStorage.getItem(KEY)
    return v === 'drums' || v === 'nutrition' ? v : 'nutrition'
  } catch {
    return 'nutrition'
  }
}

export function rememberModule(id: ModuleId): void {
  try {
    localStorage.setItem(KEY, id)
  } catch {
    /* private mode: ignore */
  }
}

/** The module whose base path the given pathname is under, if any. */
export function moduleForPath(pathname: string): ModuleDef | undefined {
  return MODULES.find((m) => pathname === m.base || pathname.startsWith(m.base + '/'))
}
