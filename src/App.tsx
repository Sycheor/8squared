import { Route, Routes } from 'react-router-dom'
import MainScreen from './pages/MainScreen.tsx'
import { useApplyTheme } from './themes/applyTheme.ts'

// "/" (menu) and "/analysis" share one MainScreen that stays mounted, so going from the
// 3D menu to the analysis board never reloads the board. Future screens get their own routes.
export default function App() {
  useApplyTheme()
  return (
    <Routes>
      <Route element={<MainScreen />}>
        <Route index element={null} />
        <Route path="analysis" element={null} />
      </Route>
    </Routes>
  )
}
