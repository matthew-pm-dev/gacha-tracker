import { liveQuery } from 'dexie'
import { useLiveQuery } from 'dexie-react-hooks'
import { useEffect } from 'react'
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import { backupStatus } from '../calc/backupstatus'
import { dailySnapshot, getBackupFolder, requestPersistence, writeFolderBackup } from '../db/backup'
import { db } from '../db/db'
import { getGlobalSetting, setGlobalSetting } from '../db/settings'
import { GAMES, getGame } from '../games'
import { gamePath, gameTabs, OVERVIEW_VIEWS, overviewPath, overviewView } from '../games/tabs'
import { DuplicateNotice } from './DuplicateNotice'
import { LegalNotice } from './LegalNotice'
import { Notice } from './Notice'
import { PassNotice } from './PassNotice'
import { SharingBar } from './SharingBar'
import { neighbour, useSwitchGames, type Direction } from './switchGames'
import { TabIcon } from './TabIcon'

/** Writes a folder backup a few seconds after any data change (if a folder is connected). */
function useAutoBackup() {
  const connected = useLiveQuery(async () => !!(await getBackupFolder()))
  useEffect(() => {
    // Watching means reading everything again after each change, so only when it's for something.
    if (!connected) return
    let timer: ReturnType<typeof setTimeout> | undefined
    let first = true
    const sub = liveQuery(() =>
      Promise.all([
        db.purchases.toArray(),
        db.customItems.toArray(),
        db.banners.toArray(),
        db.pulls.toArray(),
        db.gear.toArray(),
        db.loadouts.toArray(),
        db.roster.toArray(),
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
  }, [connected])
}

/** How old the last backup is. After 30 days it's a red warning, and clicking that dismisses it (backupstatus.ts). */
function BackupStatus() {
  const times = useLiveQuery(async () => ({
    lastBackupAt: await getGlobalSetting('lastBackupAt'),
    waitingSince: await getGlobalSetting('lastBackupWaitingSince'),
    dismissedFor: await getGlobalSetting('lastBackupDismissedFor'),
  }))
  const startWaiting = !!times && !times.lastBackupAt && !times.waitingSince
  useEffect(() => {
    if (startWaiting) void setGlobalSetting('lastBackupWaitingSince', new Date().toISOString())
  }, [startWaiting])
  if (!times) return null
  const { level, text, since } = backupStatus(times)
  if (level === 'urgent') {
    return (
      <button type="button" className="backup-urgent" onClick={() => void setGlobalSetting('lastBackupDismissedFor', since)}>
        <b>⚠ {text}</b> <small>Click to dismiss</small>
      </button>
    )
  }
  return (
    <NavLink to="/settings" className={`backup-status ${level}`}>
      {level === 'warn' ? '⚠ ' : '✓ '}
      {text}
    </NavLink>
  )
}

/**
 * What's open, from the address: a game (its id) or one of the Overview's views, and the tab. Layout sits above
 * the game's route, so useParams can't tell. After switching to a game or the Overview without the tab, it's still
 * the tab from before, so the next game opens on it again.
 */
function useOpenPage() {
  const { pathname, search, state } = useLocation()
  const [, gameId = '', tab] = pathname.match(/^\/game\/([^/]+)(?:\/([^/]+))?/) ?? []
  const view = pathname === '/' ? overviewView(search) : undefined
  return { gameId, view, tab: tab ?? (state as { tab?: string } | null)?.tab ?? view?.tab }
}

/** The Overview, which opens on the view that matches the open tab, and icons straight to its views. */
function OverviewLinks() {
  const { view, tab } = useOpenPage()
  return (
    <div className={`game-link overview-link ${view ? 'active' : ''}`}>
      <NavLink to={overviewPath(tab)} state={{ tab }} end className="game-name">
        Overview
      </NavLink>
      <div className="quick-links">
        {/* Not NavLinks: those ignore the "?view=" part, so all would look open. */}
        {OVERVIEW_VIEWS.map((v) => (
          <Link key={v.id} to={v.to} className={v === view ? 'active' : undefined} aria-current={v === view ? 'page' : undefined} title={v.label} aria-label={`Overview: ${v.label}`}>
            <TabIcon tab={v.tab} />
          </Link>
        ))}
      </div>
    </div>
  )
}

/** Each game's name, which keeps the open tab where that game has it, and icons straight to its main tabs. */
function GameLinks({ go }: { go: (direction: Direction) => void }) {
  const { gameId, tab } = useOpenPage()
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
        {direction === -1 && <span className="text-sign">‹</span>}
        {direction === 1 ? `${key} ` : ` ${key}`}
        {direction === 1 && <span className="text-sign">›</span>}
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
                <NavLink key={t.id} to={gamePath(g, t.id)} end={t.id === 'summary'} title={t.label} aria-label={`${g.name}: ${t.label}`}>
                  <TabIcon tab={t.id} gear={g.gear ?? g.gearSoon} />
                </NavLink>
              ))}
          </div>
        </div>
      ))}
    </div>
  )
}

/** The Overview and the games as a dropdown, for narrow windows where the sidebar becomes a bar at the top. */
function GamePicker() {
  const navigate = useNavigate()
  const { gameId, view, tab } = useOpenPage()
  const open = (id: string) => {
    const game = getGame(id)
    void navigate(game ? gamePath(game, tab) : overviewPath(tab), { state: { tab } })
  }
  return (
    <select className="game-picker" aria-label="Overview or game" value={view ? 'overview' : gameId} onChange={(e) => open(e.target.value)}>
      <option value="" disabled hidden>
        Choose a game…
      </option>
      <option value="overview">Overview</option>
      <optgroup label="Games">
        {GAMES.map((g) => (
          <option key={g.id} value={g.id}>
            {g.name}
            {!g.available ? ' (soon)' : g.wip ? ' (WIP)' : ''}
          </option>
        ))}
      </optgroup>
    </select>
  )
}

export function Layout() {
  useAutoBackup()
  const { gameId, tab } = useOpenPage()
  const openGame = getGame(gameId)
  const { go, page } = useSwitchGames(gameId, tab)
  useEffect(() => {
    void requestPersistence()
    void dailySnapshot()
  }, [])

  return (
    <>
      <SharingBar />
      <div className="layout">
        <nav className="sidebar">
          <Link to={overviewPath(tab)} state={{ tab }} className="brand">
            Gacha Tracker
          </Link>
          <GamePicker />
          <OverviewLinks />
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
          <LegalNotice games={openGame ? [openGame] : GAMES} />
        </main>
        <div className="corner-notices">
          <DuplicateNotice />
          <PassNotice />
        </div>
        <Notice />
      </div>
    </>
  )
}
