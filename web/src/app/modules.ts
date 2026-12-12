// The site's modules: each has a base path and its own bottom tab bar.

export type ModuleId = 'nutrition' | 'drums'

export type Tab = { to: string; label: string; icon: string }

export type ModuleDef = { id: ModuleId; label: string; base: string; tabs: Tab[] }

export const MODULES: ModuleDef[] = [
  {
    id: 'nutrition',
    label: 'Nutrition',
    base: '/nutrition',
    tabs: [
      { to: '/nutrition', label: 'Today', icon: 'M12 3v2m0 14v2m9-9h-2M5 12H3m15.4-6.4-1.4 1.4M7 17l-1.4 1.4m12.8 0L17 17M7 7 5.6 5.6M16 12a4 4 0 1 1-8 0 4 4 0 0 1 8 0Z' },
      { to: '/nutrition/progress', label: 'Progress', icon: 'M3 17l6-6 4 4 8-8M15 7h6v6' },
      { to: '/nutrition/edit', label: 'Edit', icon: 'M4 20h4L19 9l-4-4L4 16v4Zm9-13 4 4' },
    ],
  },
  {
    id: 'drums',
    label: 'Drums',
    base: '/drums',
    tabs: [
      { to: '/drums', label: 'Home', icon: 'M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6h-6v6H4a1 1 0 0 1-1-1v-9Z' },
      { to: '/drums/skills', label: 'Skills', icon: 'M4 6h16M4 12h16M4 18h10' },
      { to: '/drums/songs', label: 'Songs', icon: 'M9 18V5l11-2v13M9 18a3 3 0 1 1-6 0 3 3 0 0 1 6 0Zm11-2a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z' },
      { to: '/drums/year', label: 'Year', icon: 'M4 5h16v15H4zM4 10h16M9 3v4m6-4v4' },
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
