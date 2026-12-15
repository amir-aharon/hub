import { Navigate, Route, Routes, useNavigate, useParams } from 'react-router-dom'
import { useWide } from '../../ui/useWide'
import { Sheet } from '../../ui/motion'
import { DayView } from './day/DayView'
import { Progress } from './progress/Progress'
import Plan, { PlanList } from './plan/Plan'

const DAY = /^day\/(\d{4}-\d{2}-\d{2})$/

/**
 * One component for every nutrition page, so nothing remounts when the route changes:
 * the day view (and its slide) survives Today <-> past day on the phone, and on a laptop
 * (>= 900 px) the day column stays mounted while Progress and the Plan sheet come and go.
 * Phone: Today / past day, Progress and Plan are separate pages. Laptop: the day (today, or
 * the day:date route's day) in a 400 px column, Progress filling the rest; /plan also opens
 * the Plan sheet over it.
 */
function Nutrition() {
  const rest = (useParams()['*'] ?? '').replace(/\/$/, '')
  const wide = useWide()
  const navigate = useNavigate()

  const dayMatch = DAY.exec(rest)
  const isDay = rest === '' || dayMatch !== null
  const date = dayMatch ? dayMatch[1] : undefined
  if (!isDay && rest !== 'progress' && rest !== 'plan') return <Navigate to="/nutrition" replace />

  const planOpen = rest === 'plan'
  // Closing the sheet goes back when there is an in-app entry behind it (react-router's history
  // index), else to Progress. A cold redirect has index 0, so it never leaves the app.
  const closePlan = () => {
    const idx = (window.history.state as { idx?: number } | null)?.idx ?? 0
    if (idx > 0) navigate(-1)
    else navigate('/nutrition/progress', { replace: true })
  }

  if (!wide) {
    if (isDay) return <DayView date={date} />
    return rest === 'progress' ? <Progress /> : <Plan />
  }
  return (
    <>
      <div className="flex items-start">
        <div className="w-[400px] shrink-0 border-r-[0.5px] border-[rgba(84,84,88,.5)] pr-4">
          <DayView date={date} />
        </div>
        <div className="min-w-0 flex-1 pl-7">
          <Progress wide onPlan={() => navigate('/nutrition/plan')} />
        </div>
      </div>
      <Sheet open={planOpen} onClose={closePlan}>
        <PlanList inSheet onDone={closePlan} />
      </Sheet>
    </>
  )
}

export default function NutritionRoutes() {
  return (
    <Routes>
      <Route path="edit" element={<Navigate to="/nutrition/plan" replace />} />
      <Route path="*" element={<Nutrition />} />
    </Routes>
  )
}
