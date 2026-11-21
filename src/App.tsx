import { Route, Routes } from 'react-router-dom'
import AnalysisPage from './pages/AnalysisPage.tsx'
import MenuPage from './pages/MenuPage.tsx'

// Every screen in the app gets one route here.
export default function App() {
  return (
    <Routes>
      <Route path="/" element={<MenuPage />} />
      <Route path="/analysis" element={<AnalysisPage />} />
    </Routes>
  )
}
