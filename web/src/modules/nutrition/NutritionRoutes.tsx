import { Navigate, Route, Routes, useParams } from 'react-router-dom'
import { DayView } from './day/DayView'

// Placeholders: Tasks 6-10 replace each screen.
// One component type for Today and past days, so the day view (and its slide) survives the route change.
function DayRoute() {
  const { date } = useParams()
  return <DayView date={date} />
}

const Placeholder = ({ title }: { title: string }) => <h1 className="text-xl font-semibold text-zinc-50">{title}</h1>

export default function NutritionRoutes() {
  return (
    <Routes>
      <Route index element={<DayRoute />} />
      <Route path="day/:date" element={<DayRoute />} />
      <Route path="progress" element={<Placeholder title="Progress" />} />
      <Route path="plan" element={<Placeholder title="Plan" />} />
      <Route path="edit" element={<Navigate to="/nutrition/plan" replace />} />
      <Route path="*" element={<Navigate to="/nutrition" replace />} />
    </Routes>
  )
}
