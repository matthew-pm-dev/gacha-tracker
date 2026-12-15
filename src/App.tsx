import { HashRouter, Route, Routes } from 'react-router-dom'
import { GamePage } from './ui/GamePage'
import { HomePage } from './ui/HomePage'
import { Layout } from './ui/Layout'
import { SettingsPage } from './ui/SettingsPage'

export default function App() {
  return (
    <HashRouter>
      <Routes>
        <Route element={<Layout />}>
          <Route index element={<HomePage />} />
          <Route path="game/:gameId" element={<GamePage />} />
          <Route path="game/:gameId/:tab" element={<GamePage />} />
          <Route path="settings" element={<SettingsPage />} />
        </Route>
      </Routes>
    </HashRouter>
  )
}
