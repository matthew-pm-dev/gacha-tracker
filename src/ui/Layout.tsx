import { liveQuery } from 'dexie'
import { useLiveQuery } from 'dexie-react-hooks'
import { useEffect } from 'react'
import { NavLink, Outlet } from 'react-router-dom'
import { adoptOrphanItems, dailySnapshot, requestPersistence, writeFolderBackup } from '../db/backup'
import { db } from '../db/db'
import { useGlobalSetting } from '../db/settings'
import { GAMES } from '../games'

const STALE_BACKUP_DAYS = 7

/** Writes a folder backup a few seconds after any data change (if a folder is connected). */
function useAutoBackup() {
  // Items removed from the built-in lists stay usable for purchases that have them.
  useEffect(() => {
    void adoptOrphanItems()
  }, [])

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined
    let first = true
    const sub = liveQuery(() =>
      Promise.all([
        db.purchases.toArray(),
        db.customItems.toArray(),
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

export function Layout() {
  useAutoBackup()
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
        <div className="nav-section">Games</div>
        {GAMES.map((g) => (
          <NavLink key={g.id} to={`/game/${g.id}`} className={g.available ? '' : 'soon'}>
            {g.name}
            {!g.available && <span className="tag">soon</span>}
            {g.wip && <span className="tag" title="Work in progress: only part of the store is set up">WIP</span>}
          </NavLink>
        ))}
        <div className="spacer" />
        <BackupStatus />
        <NavLink to="/settings">Backups &amp; settings</NavLink>
      </nav>
      <main>
        <Outlet />
      </main>
    </div>
  )
}
