import { Navigate, Route, Routes } from 'react-router-dom'
import Home from './Home'
import Skills from './Skills'
import Songs from './Songs'
import Year from './Year'

function Placeholder({ title }: { title: string }) {
  return <h1 className="text-xl font-semibold text-zinc-50">{title}</h1>
}

export default function DrumsRoutes() {
  return (
    <Routes>
      <Route index element={<Home />} />
      <Route path="skills" element={<Skills />} />
      <Route path="songs" element={<Songs />} />
      <Route path="year" element={<Year />} />
      <Route path="review" element={<Placeholder title="Review" />} />
      <Route path="*" element={<Navigate to="/drums" replace />} />
    </Routes>
  )
}
