import { Navigate, Route, Routes } from 'react-router-dom'

// Placeholders: Tasks 6-10 replace each screen.
const Placeholder = ({ title }: { title: string }) => <h1 className="text-xl font-semibold text-zinc-50">{title}</h1>

export default function NutritionRoutes() {
  return (
    <Routes>
      <Route index element={<Placeholder title="Today" />} />
      <Route path="day/:date" element={<Placeholder title="Day" />} />
      <Route path="progress" element={<Placeholder title="Progress" />} />
      <Route path="plan" element={<Placeholder title="Plan" />} />
      <Route path="edit" element={<Navigate to="/nutrition/plan" replace />} />
      <Route path="*" element={<Navigate to="/nutrition" replace />} />
    </Routes>
  )
}
