import type { ReactNode } from 'react'
import { Navigate, Route, Routes, useParams } from 'react-router-dom'
import { useWide } from '../../ui/useWide'
import { DayView } from './day/DayView'
import { Progress } from './progress/Progress'

// Placeholders: Tasks 9-10 replace the rest.

/** Laptop width: the day on the left in a phone-width column, Progress filling the rest. */
function Split({ day }: { day: ReactNode }) {
  return (
    <div className="flex items-start">
      <div className="w-[384px] shrink-0 border-r-[0.5px] border-[rgba(84,84,88,.5)] pr-4">{day}</div>
      <div className="min-w-0 flex-1 pl-7">
        <Progress wide />
      </div>
    </div>
  )
}

// One component type for Today and past days, so the day view (and its slide) survives the route change.
function DayRoute() {
  const { date } = useParams()
  const wide = useWide()
  const day = <DayView date={date} />
  return wide ? <Split day={day} /> : day
}

function ProgressRoute() {
  const wide = useWide()
  return wide ? <Split day={<DayView />} /> : <Progress />
}

const Placeholder = ({ title }: { title: string }) => <h1 className="text-xl font-semibold text-zinc-50">{title}</h1>

export default function NutritionRoutes() {
  return (
    <Routes>
      <Route index element={<DayRoute />} />
      <Route path="day/:date" element={<DayRoute />} />
      <Route path="progress" element={<ProgressRoute />} />
      <Route path="plan" element={<Placeholder title="Plan" />} />
      <Route path="edit" element={<Navigate to="/nutrition/plan" replace />} />
      <Route path="*" element={<Navigate to="/nutrition" replace />} />
    </Routes>
  )
}
