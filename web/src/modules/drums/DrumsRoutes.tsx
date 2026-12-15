import { Navigate, Route, Routes } from 'react-router-dom'
import Today from './today/Today'
import Skills from './skills/Skills'
import Songs from './songs/Songs'
import Year from './year/Year'
import Review from './review/Review'

export default function DrumsRoutes() {
  return (
    <Routes>
      <Route index element={<Today />} />
      <Route path="skills" element={<Skills />} />
      <Route path="songs" element={<Songs />} />
      <Route path="year" element={<Year />} />
      <Route path="review" element={<Review />} />
      <Route path="*" element={<Navigate to="/drums" replace />} />
    </Routes>
  )
}
