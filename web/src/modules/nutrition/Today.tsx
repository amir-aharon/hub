import { Link } from 'react-router-dom'
import { Badge, Card, ErrorNote, Loading, Stat } from '../../ui'
import type { Tone } from '../../ui'
import { formatDayStatus, int, num, signed, weekdayInitial, shortDate } from '../../lib/format'
import { useToday, useWarnings, useWeek, type Status, type WeekData } from './queries'
import { Warnings } from './Warnings'

const statusTone: Record<Status, Tone> = { deficit: 'ok', even: 'default', surplus: 'bad' }

export default function Today() {
  const today = useToday()
  const week = useWeek()
  const warnings = useWarnings()

  return (
    <div className="space-y-4">
      <header className="flex items-baseline justify-between">
        <h1 className="text-xl font-semibold text-zinc-50">Today</h1>
        {today.data?.day && <span className="text-sm text-zinc-500">{shortDate(today.data.day)}</span>}
      </header>

      <Warnings rows={warnings.data} />
      <ErrorNote error={today.error ?? week.error ?? warnings.error} />

      <SpaceCard state={today} />
      <WeekCard data={week.data} loading={week.loading && !week.data} />
    </div>
  )
}

function SpaceCard({ state }: { state: ReturnType<typeof useToday> }) {
  if (state.loading && !state.data) return <Card><Loading /></Card>
  const t = state.data
  const budget = num(t?.budget)
  if (!t || budget === null) {
    return (
      <Card>
        <p className="text-sm text-zinc-400">
          No calorie budget set yet. Set targets in{' '}
          <Link to="/nutrition/edit" className="text-emerald-400 underline">Edit</Link> or by chat.
        </p>
      </Card>
    )
  }

  const space = num(t.space_left) ?? budget
  const protein = num(t.protein_g) ?? 0
  const proteinTarget = num(t.protein_target)
  const proteinPct = proteinTarget ? Math.min(100, (protein / proteinTarget) * 100) : 0
  const logged = num(t.kcal_mid) ?? 0

  return (
    <Card>
      <Stat
        size="lg"
        label={space < 0 ? 'Over budget today' : 'Space left today'}
        value={int(Math.abs(space))}
        tone={space < 0 ? 'bad' : 'default'}
        sub={
          space < 0
            ? `${int(Math.max(0, -(num(t.space_left_high) ?? space)))}–${int(-(num(t.space_left_low) ?? space))} kcal over`
            : `${int(t.space_left_low ?? space)}–${int(t.space_left_high ?? space)} kcal`
        }
      />
      <div className="mt-1 text-xs text-zinc-500">
        logged ~{int(logged)} of {int(budget)} budget
      </div>

      <div className="mt-5">
        <div className="flex items-baseline justify-between text-sm">
          <span className="text-zinc-400">Protein</span>
          <span className="tabular-nums text-zinc-100">
            {int(protein)} / {proteinTarget === null ? '–' : int(proteinTarget)} g
          </span>
        </div>
        <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-zinc-800">
          <div
            className={`h-full rounded-full ${proteinPct >= 100 ? 'bg-emerald-400' : 'bg-sky-400'}`}
            style={{ width: `${proteinPct}%` }}
          />
        </div>
      </div>
    </Card>
  )
}

function WeekCard({ data, loading }: { data: WeekData | null; loading: boolean }) {
  if (loading) return <Card title="This week"><Loading /></Card>
  if (!data) return null
  const bal = data.balance
  const unconfirmed = num(bal?.unconfirmed) ?? 0
  const balance = num(bal?.balance)

  return (
    <Card
      title="This week"
      action={
        <div className="flex items-center gap-2">
          {unconfirmed > 0 && <Badge tone="warn">{unconfirmed} unconfirmed</Badge>}
          <span className="text-sm text-zinc-400">
            balance{' '}
            <span className={`font-semibold tabular-nums ${balance !== null && balance > 0 ? 'text-emerald-400' : balance !== null && balance < 0 ? 'text-rose-400' : 'text-zinc-100'}`}>
              {balance === null ? '0' : signed(balance)}
            </span>
          </span>
        </div>
      }
    >
      <div className="grid grid-cols-7 gap-1.5">
        {data.days.map(({ day, row }) => {
          const isToday = day === data.today
          const future = day > data.today
          const status = row?.status ?? null
          const confirmed = !!row?.confirmed
          const tone = status ? statusTone[status] : 'muted'
          return (
            <div
              key={day}
              className={`flex flex-col items-center gap-1 rounded-lg py-2 ${
                isToday ? 'bg-zinc-800 ring-1 ring-zinc-600' : 'bg-zinc-950/60'
              } ${future ? 'opacity-40' : ''}`}
              title={`${shortDate(day)}: ${formatDayStatus(status, confirmed)}`}
            >
              <span className="text-xs font-medium text-zinc-400">{weekdayInitial(day)}</span>
              <StatusDot tone={tone} confirmed={confirmed} empty={!status} />
              <span className={`text-center text-[10px] leading-tight ${status ? toneTextSmall[tone] : 'text-zinc-600'}`}>
                {status ? formatDayStatus(status, confirmed) : '–'}
              </span>
            </div>
          )
        })}
      </div>
      <div className="mt-3 flex gap-3 text-xs text-zinc-500 tabular-nums">
        <span>{int(bal?.deficit ?? 0)} deficit</span>
        <span>{int(bal?.even ?? 0)} even</span>
        <span>{int(bal?.surplus ?? 0)} surplus</span>
        <span className="ml-auto">~ = provisional</span>
      </div>
    </Card>
  )
}

const toneTextSmall: Record<Tone, string> = {
  ok: 'text-emerald-400',
  warn: 'text-amber-400',
  bad: 'text-rose-400',
  muted: 'text-zinc-500',
  default: 'text-zinc-300',
}

const dotFill: Record<Tone, string> = {
  ok: 'bg-emerald-400 border-emerald-400',
  warn: 'bg-amber-400 border-amber-400',
  bad: 'bg-rose-400 border-rose-400',
  muted: 'bg-zinc-700 border-zinc-700',
  default: 'bg-zinc-300 border-zinc-300',
}

/** Filled dot = confirmed, hollow ring = provisional, faint = no status. */
function StatusDot({ tone, confirmed, empty }: { tone: Tone; confirmed: boolean; empty: boolean }) {
  if (empty) return <span className="h-3 w-3 rounded-full border border-dashed border-zinc-700" />
  return (
    <span
      className={`h-3 w-3 rounded-full border-2 ${dotFill[tone]} ${confirmed ? '' : 'bg-transparent!'}`}
    />
  )
}
