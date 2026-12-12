import { Navigate, Route, Routes } from 'react-router-dom'

function Placeholder({ title }: { title: string }) {
  return <h1 className="text-xl font-semibold text-zinc-50">{title}</h1>
}

export default function DrumsRoutes() {
  return (
    <Routes>
      <Route index element={<Placeholder title="Home" />} />
      <Route path="skills" element={<Placeholder title="Skills" />} />
      <Route path="songs" element={<Placeholder title="Songs" />} />
      <Route path="year" element={<Placeholder title="Year" />} />
      <Route path="review" element={<Placeholder title="Review" />} />
      <Route path="*" element={<Navigate to="/drums" replace />} />
    </Routes>
  )
}
