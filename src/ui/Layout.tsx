import { liveQuery } from 'dexie'
import { useLiveQuery } from 'dexie-react-hooks'
import { useEffect } from 'react'
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import { dailySnapshot, requestPersistence, writeFolderBackup } from '../db/backup'
import { db } from '../db/db'
import { useGlobalSetting } from '../db/settings'
import { GAMES, getGame } from '../games'
import { gamePath, gameTabs } from '../games/tabs'
import { PassNotice } from './PassNotice'
import { neighbour, useSwitchGames, type Direction } from './switchGames'
import { TabIcon } from './TabIcon'

const STALE_BACKUP_DAYS = 7

/** Writes a folder backup a few seconds after any data change (if a folder is connected). */
function useAutoBackup() {

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined
    let first = true
    const sub = liveQuery(() =>
      Promise.all([
        db.purchases.toArray(),
        db.customItems.toArray(),
        db.banners.toArray(),
        db.pulls.toArray(),
        // All settings except backup bookkeeping (which changes on every backup).
        db.settings.filter((s) => !s.key.startsWith('lastBackup')).toArray(),
      ]),
    ).subscribe({
      next: () => {
        if (first) {
          first = false
          return
        }
        clearTimeout(timer)
        timer = setTimeout(() => void writeFolderBackup().catch(() => {}), 3000)
      },
    })
    return () => {
      clearTimeout(timer)
      sub.unsubscribe()
    }
  }, [])
}

function BackupStatus() {
  const lastAt = useGlobalSetting('lastBackupAt')
  const count = useLiveQuery(() => db.purchases.count(), [])
  if (!count) return null
  const days = lastAt ? Math.floor((Date.now() - Date.parse(lastAt)) / 86_400_000) : null
  const stale = days == null || days >= STALE_BACKUP_DAYS
  const text = days == null ? 'Never backed up' : days === 0 ? 'Backed up today' : `Last backup ${days}d ago`
  return (
    <NavLink to="/settings" className={`backup-status ${stale ? 'warn' : 'ok'}`}>
      {stale ? '⚠ ' : '✓ '}
      {text}
    </NavLink>
  )
}

/**
 * The game and tab that are open, from the address. Layout sits above the game's route, so useParams can't tell.
 * After switching to a game without the tab, it's still the tab from before, so the next game opens on it again.
 */
function useOpenGame() {
  const { pathname, state } = useLocation()
  const [, gameId = '', tab] = pathname.match(/^\/game\/([^/]+)(?:\/([^/]+))?/) ?? []
  return { gameId, tab: tab ?? (state as { tab?: string } | null)?.tab }
}

/** Each game's name, which keeps the open tab where that game has it, and icons straight to its main tabs. */
function GameLinks({ go }: { go: (direction: Direction) => void }) {
  const { gameId, tab } = useOpenGame()
  // Shows that the keys exist, and works as a button too.
  const keycap = (key: string, direction: Direction) => {
    const game = neighbour(GAMES, gameId, direction)
    const which = direction === 1 ? 'Next' : 'Previous'
    return (
      <button
        type="button"
        className="keycap"
        disabled={!game}
        onClick={() => go(direction)}
        aria-label={`${which} game`}
        title={game ? `${which} game: ${game.name} (${key} or ${direction === 1 ? '→' : '←'})` : 'Switches games when one is open'}
      >
        {direction === 1 ? `${key} ›` : `‹ ${key}`}
      </button>
    )
  }
  return (
    <div className="game-links">
      <div className="nav-section games-head">
        Games
        <span className="keycaps">
          {keycap('A', -1)}
          {keycap('D', 1)}
        </span>
      </div>
      {GAMES.map((g) => (
        <div key={g.id} className={`game-link ${g.id === gameId ? 'active' : ''}`}>
          <NavLink to={gamePath(g, tab)} state={{ tab }} className={g.available ? 'game-name' : 'game-name soon'}>
            {g.name}
            {!g.available && <span className="tag">soon</span>}
            {g.wip && <span className="tag" title="Work in progress: only part of the store is set up">WIP</span>}
          </NavLink>
          <div className="quick-links">
            {gameTabs(g)
              .filter((t) => t.quick)
              .map((t) => (
                <NavLink key={t.id} to={gamePath(g, t.id)} end title={t.label} aria-label={`${g.name}: ${t.label}`}>
                  <TabIcon tab={t.id} />
                </NavLink>
              ))}
          </div>
        </div>
      ))}
    </div>
  )
}

/** The games as a dropdown, for narrow windows where the sidebar becomes a bar at the top. */
function GamePicker() {
  const navigate = useNavigate()
  const { gameId, tab } = useOpenGame()
  return (
    <select className="game-picker" aria-label="Game" value={gameId} onChange={(e) => navigate(gamePath(getGame(e.target.value)!, tab), { state: { tab } })}>
      <option value="" disabled hidden>
        Choose a game…
      </option>
      {GAMES.map((g) => (
        <option key={g.id} value={g.id}>
          {g.name}
          {!g.available ? ' (soon)' : g.wip ? ' (WIP)' : ''}
        </option>
      ))}
    </select>
  )
}

export function Layout() {
  useAutoBackup()
  const { gameId, tab } = useOpenGame()
  const { go, page } = useSwitchGames(gameId, tab)
  useEffect(() => {
    void requestPersistence()
    void dailySnapshot()
  }, [])

  return (
    <div className="layout">
      <nav className="sidebar">
        <NavLink to="/" end className="brand">
          Gacha Tracker
        </NavLink>
        <GamePicker />
        <GameLinks go={go} />
        <div className="side-foot">
          <BackupStatus />
          <NavLink to="/settings">Backups &amp; settings</NavLink>
        </div>
      </nav>
      <main>
        <div ref={page}>
          <Outlet />
        </div>
      </main>
      <PassNotice />
    </div>
  )
}
