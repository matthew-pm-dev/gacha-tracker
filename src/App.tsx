import { HashRouter, NavLink, Route, Routes, useParams } from 'react-router-dom'

// Placeholder shell. Game definitions move to src/games/ in phase 1.
const GAMES = [
  { id: 'zzz', name: 'Zenless Zone Zero' },
  { id: 'genshin', name: 'Genshin Impact' },
  { id: 'hsr', name: 'Honkai: Star Rail' },
  { id: 'hi3', name: 'Honkai Impact 3rd' },
  { id: 'endfield', name: 'Arknights: Endfield' },
  { id: 'arknights', name: 'Arknights' },
]

function GamePage() {
  const { gameId } = useParams()
  const game = GAMES.find((g) => g.id === gameId)
  if (!game) return <p>Unknown game.</p>
  return (
    <section>
      <h2>{game.name}</h2>
      <p>Spend tracker coming in phase 1.</p>
    </section>
  )
}

export default function App() {
  return (
    <HashRouter>
      <div className="layout">
        <nav className="sidebar">
          <h1>Gacha Tracker</h1>
          {GAMES.map((g) => (
            <NavLink key={g.id} to={`/game/${g.id}`}>
              {g.name}
            </NavLink>
          ))}
        </nav>
        <main>
          <Routes>
            <Route path="/" element={<p>Pick a game.</p>} />
            <Route path="/game/:gameId" element={<GamePage />} />
          </Routes>
        </main>
      </div>
    </HashRouter>
  )
}
