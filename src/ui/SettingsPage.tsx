import { setAdvanced } from '../db/beta'
import { useLiveQuery } from 'dexie-react-hooks'
import { useEffect, useRef, useState } from 'react'
import { WORN_HOURS } from '../calc/conflicts'
import { addedText, fileText } from '../calc/importtext'
import {
  type FolderState,
  backupFolderState,
  chooseBackupFolder,
  createSnapshot,
  downloadBackup,
  folderBackupSupported,
  forgetBackupFolder,
  getBackupFolder,
  addData,
  deleteAllData,
  importData,
  isPersisted,
  listSnapshots,
  parseBackup,
  reconnectBackupFolder,
  requestPersistence,
  restoreSnapshot,
  writeFolderBackup,
} from '../db/backup'
import { setGlobalSetting, useGlobalSetting } from '../db/settings'

function when(iso: string): string {
  return new Date(iso).toLocaleString('en-CA', { dateStyle: 'medium', timeStyle: 'short' })
}

export function SettingsPage() {
  const fxFee = useGlobalSetting('fxFee')
  const askToMerge = useGlobalSetting('askToMerge')
  const advanced = useGlobalSetting('advanced')
  const wornHours = useGlobalSetting('wornHours')
  const lastBackupAt = useGlobalSetting('lastBackupAt')
  const lastBackupKind = useGlobalSetting('lastBackupKind')
  const snapshots = useLiveQuery(listSnapshots, [])
  const [persisted, setPersisted] = useState<boolean | null>(null)
  const [folder, setFolder] = useState<{ state: FolderState; name: string }>({ state: 'none', name: '' })
  const [message, setMessage] = useState('')
  const fileInput = useRef<HTMLInputElement>(null)

  async function refresh() {
    setPersisted(await isPersisted())
    const h = await getBackupFolder()
    setFolder({ state: await backupFolderState(), name: h?.name ?? '' })
  }
  useEffect(() => {
    void refresh()
  }, [])

  // Importing normally replaces everything (restoring after data loss); ticked, the file's purchases are added.
  const [addMode, setAddMode] = useState(false)

  async function run(fn: () => Promise<unknown>, ok: string) {
    setMessage('')
    try {
      await fn()
      if (ok) setMessage(ok)
    } catch (e) {
      if ((e as Error).name !== 'AbortError') setMessage(`Error: ${(e as Error).message}`)
    }
    await refresh()
  }

  async function onImport(file: File) {
    const text = await file.text()
    try {
      const parsed = parseBackup(text)
      const what = fileText(parsed)
      if (addMode) {
        const ok = confirm(
          `Add ${what} from this file to your current data?\n\n` +
            `Everything you already have is kept. Anything already in the app is skipped.\n` +
            `A restore point is taken first, so this can be undone.`,
        )
        if (!ok) return
        await run(async () => {
          setMessage(addedText(await addData(text)))
        }, '')
        return
      }
      const ok = confirm(
        `Replace ALL current data with this backup?\n\n` +
          `Backup from ${when(parsed.exportedAt)}: ${what}.\n\n` +
          `A restore point of your current data is taken first, so this can be undone.`,
      )
      if (!ok) return
      await run(() => importData(text), `Imported ${what}.`)
    } catch (e) {
      setMessage(`Error: ${(e as Error).message}`)
    }
  }

  async function onDeleteAll() {
    const typed = prompt(
      'This deletes ALL your data in this browser, restore points included, and cannot be undone.\n\n' +
        'Download a backup first if you might want it back.\n\nType DELETE to confirm.',
    )
    if (typed?.trim().toUpperCase() !== 'DELETE') return
    await run(deleteAllData, 'All data deleted.')
  }

  async function onRestore(id: string, label: string) {
    if (!confirm(`Restore "${label}"? Your current data is saved as a restore point first.`)) return
    await run(() => restoreSnapshot(id), 'Restored.')
  }

  return (
    <section className="settings">
      <h1>Backups &amp; settings</h1>
      {message && <p className={message.startsWith('Error') ? 'error' : 'notice'}>{message}</p>}

      <div className="card">
        <h2>Where your data lives</h2>
        <p>
          Everything is stored in this browser on this device. Nothing is sent to a server. Clearing site data or
          resetting the browser deletes it, so keep backups.
        </p>
        <p>
          Protected storage:{' '}
          {persisted == null ? '…' : persisted ? (
            <b className="good">on</b>
          ) : (
            <>
              <b className="bad">off</b>{' '}
              <button onClick={() => run(requestPersistence, 'Requested.')}>Turn on</button>{' '}
              <small className="muted">Stops the browser deleting data when the disk is low.</small>
            </>
          )}
        </p>
        <p>
          Last backup: <b>{lastBackupAt ? `${when(lastBackupAt)} (${lastBackupKind === 'folder' ? 'folder' : 'download'})` : 'never'}</b>
        </p>
      </div>

      <div className="card">
        <h2>Automatic backups to a folder</h2>
        {!folderBackupSupported() ? (
          <p className="muted">
            Your browser can't write to folders. Use Chrome or Edge for automatic backups, or download backups below.
          </p>
        ) : (
          <>
            <p>
              Pick a folder once and the app saves a backup file there after every change (one file per day, last 30
              kept). Choose a folder inside OneDrive, Dropbox or Google Drive for an off-device copy.
            </p>
            {folder.state === 'none' && (
              <button className="primary" onClick={() => run(chooseBackupFolder, 'Backup folder set and first backup written.')}>
                Choose backup folder
              </button>
            )}
            {folder.state === 'ready' && (
              <p>
                <b className="good">On</b>: saving to <b>{folder.name}</b>.{' '}
                <button onClick={() => run(writeFolderBackup, 'Backup written.')}>Back up now</button>{' '}
                <button className="link" onClick={() => run(chooseBackupFolder, 'Backup folder changed.')}>
                  Change folder
                </button>{' '}
                <button className="link danger" onClick={() => run(forgetBackupFolder, 'Automatic backups turned off.')}>
                  Turn off
                </button>
              </p>
            )}
            {folder.state === 'needs-permission' && (
              <p>
                <b className="bad">Paused</b>: the browser needs your OK again to write to <b>{folder.name}</b> (it asks
                once per session).{' '}
                <button className="primary" onClick={() => run(reconnectBackupFolder, 'Reconnected and backed up.')}>
                  Allow backups
                </button>
              </p>
            )}
          </>
        )}
      </div>

      <div className="card">
        <h2>Download or restore a backup file</h2>
        <p>
          <button onClick={() => run(downloadBackup, 'Backup downloaded.')}>Download backup</button>{' '}
          <button onClick={() => fileInput.current?.click()}>Import backup…</button>
          <input
            ref={fileInput}
            type="file"
            accept="application/json,.json"
            hidden
            onChange={(e) => {
              const f = e.target.files?.[0]
              e.target.value = ''
              if (f) void onImport(f)
            }}
          />
        </p>
        <label className="small-check">
          <input type="checkbox" checked={addMode} onChange={(e) => setAddMode(e.target.checked)} />
          When importing, add what's in the file to my current data instead of replacing it
        </label>
      </div>

      <div className="card">
        <h2>Restore points</h2>
        <p className="muted">
          Kept inside the app: one per day, plus one before every import or restore (last 10). They protect against
          mistakes, not against the browser losing its data. That's what the backups above are for.
        </p>
        <p>
          <button onClick={() => run(() => createSnapshot('Manual'), 'Restore point created.')}>Create restore point</button>
        </p>
        <div className="wide">
          <table className="data">
            <tbody>
              {(snapshots ?? []).map((s) => (
                <tr key={s.id}>
                  <td>{when(s.createdAt)}</td>
                  <td>{s.reason}</td>
                  <td className="n">{s.purchases} purchases</td>
                  <td>
                    <button className="link" onClick={() => onRestore(s.id, `${s.reason}, ${when(s.createdAt)}`)}>
                      Restore
                    </button>
                  </td>
                </tr>
              ))}
              {snapshots?.length === 0 && (
                <tr>
                  <td className="muted">None yet.</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      <div className="card">
        <h2>Exchange rates</h2>
        <label>
          Card foreign transaction fee (%)
          <input
            type="number"
            step="0.1"
            min={0}
            className="money"
            value={Math.round(fxFee * 1000) / 10}
            onChange={(e) => setGlobalSetting('fxFee', (Number(e.target.value) || 0) / 100)}
          />
        </label>
        <p className="muted">
          Added to the exchange-rate estimate for purchases in other currencies, so estimates land closer to your bank
          statement (many Canadian cards charge 2.5%). Applies to new purchases. Rates come from the European Central
          Bank via frankfurter.dev.
        </p>
      </div>

      <div className="card">
        <h2>Pull tracker</h2>
        <label className="small-check">
          <input type="checkbox" checked={askToMerge} onChange={(e) => void setGlobalSetting('askToMerge', e.target.checked)} />
          Ask whether to show a banner as one entry when it's listed in parts
        </label>
        <p className="muted">
          A banner is listed in parts when you go back and forth between banners that share pity. With this off, you can
          still click “Show as one entry” in the list.
        </p>
      </div>

      <div className="card">
        <h2>Loadouts</h2>
        <label>
          Remember what you equipped for
          <select value={wornHours} onChange={(e) => void setGlobalSetting('wornHours', Number(e.target.value))}>
            {WORN_HOURS.map((h) => (
              <option key={h} value={h}>
                {h === 1 ? '1 hour' : `${h} hours`}
              </option>
            ))}
            <option value={0}>Don't remember</option>
          </select>
        </label>
        <p className="muted">
          Equipping a build then tells you when it takes an artifact or disc you just put on someone else. It never stops you.
          Those shared inside a team are separate: each team has its own switch for
          them, above its characters.
        </p>
      </div>

      <div className="card">
        <h2>Advanced features</h2>
        <label className="small-check">
          <input type="checkbox" checked={advanced} onChange={(e) => void setAdvanced(e.target.checked)} />
          Show advanced features
        </label>
        <p className="muted">
          Tools most players don't need. For now, on the Loadouts tab: adding your own artifact and disc sets, for ones the app
          doesn't have yet, and beta mode, for a second account on the beta. Turning this off hides everything you made
          with them. It's back when you turn this on again. Hidden custom
          pieces will be permanently overwritten if you edit a build that has them.
        </p>
      </div>

      <div className="card danger-zone">
        <h2>Delete all data</h2>
        <p className="muted">
          Deletes every purchase, item and setting for all games from this browser, restore points included, as if
          the app was never used. Backup files you already downloaded or saved to a folder are not touched. To delete
          one game only, use its Prices &amp; settings tab.
        </p>
        <p>
          <button className="danger" onClick={() => void onDeleteAll()}>
            Delete all data…
          </button>
        </p>
      </div>
    </section>
  )
}
