import { HashRouter, Route, Routes } from 'react-router-dom'
import { GamePage } from './ui/GamePage'
import { HomePage } from './ui/HomePage'
import { Layout } from './ui/Layout'
import { SettingsPage } from './ui/SettingsPage'
import { SharedPage } from './ui/SharedPage'

export default function App() {
  return (
    <HashRouter>
      <Routes>
        {/* Outside Layout: a shared snapshot never touches this browser's own data. */}
        <Route path="shared/:code" element={<SharedPage />} />
        <Route element={<Layout />}>
          <Route index element={<HomePage />} />
          {/* `item`: something opened on the tab, like a character. One route, so nothing restarts in between. */}
          <Route path="game/:gameId/:tab?/:item?" element={<GamePage />} />
          <Route path="settings" element={<SettingsPage />} />
        </Route>
      </Routes>
    </HashRouter>
  )
}
