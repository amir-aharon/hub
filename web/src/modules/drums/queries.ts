// Drums data: read hooks over the drums views, and writes. RLS scopes rows to the signed-in user.
// Rules (what may be logged, the review) are enforced in the database; errors carry its message.
import { core, drums } from '../../lib/supabase'
import { check, fetchLocalToday, useQuery } from '../../lib/query'
import type { Category, Outcome, SkillState } from './labels'

// ---- row types ----

export type OpenCycle = {
  id: number
  label_month: string
  started_on: string
  due_on: string
  due: boolean
  weekend_start: string
  weekend_end: string
}

export type RecentSession = {
  id: number
  played_on: string
  note: string | null
  position: number | null
  title: string | null
}

export type ExploredSession = { id: number; played_on: string; skill_name: string }

export type ActiveSkill = {
  skill_id: number
  name: string
  category: Category
  state: SkillState
  done_on: string | null
  month_n: number
  step_count: number
  cycle_sessions: number
  recent: RecentSession[]
  category_exploring: boolean
  explored: ExploredSession[]
}

export type CategoryDay = { day: string; category: Category; hit: boolean }

export type PoolSkill = {
  skill_id: number
  name: string
  category: Category
  state: SkillState
  done_on: string | null
  step_count: number
  last_step_position: number | null
  last_step_title: string | null
  explored_count: number
  unblocks: string[]
  left_cycle_month: string | null
}

export type SongStatus = {
  song_id: number
  title: string
  artist: string | null
  ready: boolean
  skills: { skill_id: number; name: string; state: SkillState }[]
}

export type CycleSummary = {
  cycle_id: number
  label_month: string
  started_on: string
  reviewed_on: string | null
  open: boolean
  done: string[]
  extended: string[]
  to_backlog: string[]
  in_progress: string[]
}

export type Step = { id: number; position: number; title: string }

/** in_cycle: the skill has been in a month, so its category is fixed. */
export type SkillDetail = { id: number; name: string; category: Category; state: SkillState; in_cycle: boolean; steps: Step[] }

export type DaySession = {
  id: number
  played_on: string
  skill_id: number
  step_id: number | null
  note: string | null
  skill: { name: string; category: Category } | null
  step: { position: number; title: string } | null
}

// ---- reads ----

export function useOpenCycle() {
  return useQuery(async () => check(await drums().from('open_cycle').select('*').maybeSingle()) as OpenCycle | null)
}

export function useActiveSkills() {
  return useQuery(async () => (check(await drums().from('active_skills').select('*')) ?? []) as ActiveSkill[])
}

/** The last `days` days (oldest first), all categories. */
export function useCategoryDays(days: number) {
  return useQuery(async () => {
    const rows = check(await drums().from('category_days').select('day,category,hit').order('day', { ascending: false }).limit(days * 3))
    return ((rows ?? []) as CategoryDay[]).reverse()
  }, [days])
}

/** The last 365 days (oldest first), one row per day: played in any category. */
export function usePracticeDays() {
  return useQuery(async () =>
    (check(await drums().from('practice_days').select('day,hit').order('day')) ?? []) as { day: string; hit: boolean }[])
}

export function usePool() {
  return useQuery(async () => (check(await drums().from('pool').select('*').order('name')) ?? []) as PoolSkill[])
}

export function useSongs() {
  return useQuery(async () => (check(await drums().from('song_status').select('*').order('title')) ?? []) as SongStatus[])
}

export function useCycleSummaries() {
  return useQuery(async () =>
    (check(await drums().from('cycle_summary').select('*').order('label_month', { ascending: false })) ?? []) as CycleSummary[])
}

export async function fetchSkill(id: number): Promise<SkillDetail | null> {
  const row = check(await drums().from('skills')
    .select('id,name,category,state,steps:skill_steps(id,position,title),cycles:cycle_skills(id)')
    .eq('id', id).maybeSingle()) as (Omit<SkillDetail, 'steps' | 'in_cycle'> & { steps: Step[]; cycles: { id: number }[] }) | null
  if (!row) return null
  const { cycles, ...rest } = row
  return { ...rest, in_cycle: cycles.length > 0, steps: [...row.steps].sort((a, b) => a.position - b.position) }
}

export function useSkill(id: number | null) {
  return useQuery(async () => (id === null ? null : fetchSkill(id)), [id])
}

/** Steps of a skill, ordered. */
export async function fetchSteps(skillId: number): Promise<Step[]> {
  const rows = check(await drums().from('skill_steps').select('id,position,title').eq('skill_id', skillId).order('position'))
  return (rows ?? []) as Step[]
}

/** The latest sessions across all skills, newest first (Today's Recent list). */
export function useRecent(limit = 5) {
  return useQuery(async () => {
    const rows = check(await drums().from('sessions')
      .select('id,played_on,skill_id,step_id,note,skill:skills(name,category),step:skill_steps(position,title)')
      .order('played_on', { ascending: false }).order('id', { ascending: false }).limit(limit))
    return (rows ?? []) as unknown as DaySession[]
  }, [limit])
}

/**
 * The played days (hit only) per category from `from` to `to` (inclusive), oldest first.
 * Misses are left out: a year of all three categories would pass the API's 1000-row limit.
 */
export function useCategoryDaysRange(from: string | null, to: string | null) {
  return useQuery(async () => {
    if (!from || !to) return [] as CategoryDay[]
    const rows = check(await drums().from('category_days').select('day,category,hit')
      .eq('hit', true).gte('day', from).lte('day', to).order('day'))
    return (rows ?? []) as CategoryDay[]
  }, [from, to])
}

/** The user's local today, with the week start setting. */
export function useToday() {
  return useQuery(async () => {
    const [today, weekStart] = await Promise.all([fetchLocalToday(), fetchWeekStartsOn()])
    return { today, weekStart }
  })
}

/** Re-inserts a deleted session (Undo). */
export async function restoreSession(s: SessionInput): Promise<void> {
  await logSession(s)
}

export function useSessionsOn(day: string | null) {
  return useQuery(async () => {
    if (!day) return [] as DaySession[]
    const rows = check(await drums().from('sessions')
      .select('id,played_on,skill_id,step_id,note,skill:skills(name,category),step:skill_steps(position,title)')
      .eq('played_on', day).order('id'))
    return (rows ?? []) as unknown as DaySession[]
  }, [day])
}

/** Week start setting (0 = Sunday … 6 = Saturday), default Monday. */
export async function fetchWeekStartsOn(): Promise<number> {
  const row = check(await core().from('settings').select('value').eq('key', 'week_starts_on').maybeSingle()) as { value: string } | null
  const n = Number(row?.value ?? 1)
  return Number.isInteger(n) && n >= 0 && n <= 6 ? n : 1
}

// ---- writes ----

export type SessionInput = { skillId: number; stepId: number | null; playedOn: string; note: string | null }

export async function logSession(s: SessionInput): Promise<void> {
  check(await drums().from('sessions').insert({
    skill_id: s.skillId, step_id: s.stepId, played_on: s.playedOn, note: s.note || null,
  }))
}

export async function updateSession(id: number, s: SessionInput): Promise<void> {
  check(await drums().from('sessions').update({
    skill_id: s.skillId, step_id: s.stepId, played_on: s.playedOn, note: s.note || null,
  }).eq('id', id))
}

export async function deleteSession(id: number): Promise<void> {
  check(await drums().from('sessions').delete().eq('id', id))
}

/** Creates a backlog skill; returns its id. */
export async function addSkill(input: { name: string; category: Category; steps: string[] }): Promise<number> {
  const row = check(await drums().from('skills')
    .insert({ name: input.name.trim(), category: input.category }).select('id').single()) as { id: number }
  if (input.steps.length) await saveSteps(row.id, input.steps.map((title) => ({ title })))
  return row.id
}

/** Name, category and steps in one transaction (drums.save_skill): all or nothing. */
export async function saveSkill(
  id: number,
  input: { name: string; category: Category; steps: { id?: number; title: string }[] },
): Promise<void> {
  check(await drums().rpc('save_skill', { p_skill: id, p_name: input.name.trim(), p_category: input.category, p_steps: input.steps }))
}

export async function setSkillState(id: number, state: 'backlog' | 'passed_on'): Promise<void> {
  check(await drums().from('skills').update({ state }).eq('id', id).in('state', ['backlog', 'passed_on']))
}

export async function markDone(id: number): Promise<void> {
  check(await drums().rpc('mark_done', { p_skill: id }))
}

export async function undoDone(id: number): Promise<void> {
  check(await drums().rpc('undo_done', { p_skill: id }))
}

export async function saveSteps(skillId: number, steps: { id?: number; title: string }[]): Promise<void> {
  check(await drums().rpc('save_steps', { p_skill: skillId, p_steps: steps }))
}

export async function addSong(input: { title: string; artist: string | null; skillIds: number[] }): Promise<void> {
  const row = check(await drums().from('songs')
    .insert({ title: input.title.trim(), artist: input.artist?.trim() || null }).select('id').single()) as { id: number }
  await setSongSkills(row.id, input.skillIds)
}

export async function updateSong(id: number, input: { title: string; artist: string | null; skillIds: number[] }): Promise<void> {
  check(await drums().from('songs').update({ title: input.title.trim(), artist: input.artist?.trim() || null }).eq('id', id))
  await setSongSkills(id, input.skillIds)
}

export async function deleteSong(id: number): Promise<void> {
  check(await drums().from('songs').delete().eq('id', id))
}

export async function setSongSkills(songId: number, skillIds: number[]): Promise<void> {
  check(await drums().from('song_skills').delete().eq('song_id', songId))
  if (skillIds.length) {
    check(await drums().from('song_skills').insert(skillIds.map((skill_id) => ({ song_id: songId, skill_id }))))
  }
}

export async function startCycle(outcomes: Record<number, Outcome>, picks: number[]): Promise<number> {
  return check(await drums().rpc('start_cycle', { p_outcomes: outcomes, p_picks: picks })) as number
}

/** Readable text for a database error ("drums: step required…" -> "Step required…"). */
export function friendly(e: unknown): string {
  const msg = e instanceof Error ? e.message : String(e)
  const m = msg.replace(/^drums:\s*/, '')
  if (/duplicate key.*skills_user_id_name_key/.test(m)) return 'A skill with that name already exists.'
  return m.charAt(0).toUpperCase() + m.slice(1)
}
