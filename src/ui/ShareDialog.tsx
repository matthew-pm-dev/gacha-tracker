import { toPng } from 'html-to-image'
import { type ReactNode, useEffect, useRef, useState } from 'react'
import { channelLabel } from '../calc/channels'
import { buildShare, encodeShare, type SharedData, type ShareSections } from '../calc/share'
import type { Summary } from '../calc/summary'
import { useGlobalSetting } from '../db/settings'
import type { GameConfig } from '../games/types'
import { VERSIONS } from '../games/versions'
import { todayISO } from '../lib/dates'
import { SharedSnapshot } from './SharedPage'

const LABELS: [keyof ShareSections, string][] = [
  ['items', 'By item'],
  ['channels', 'By channel (where you buy)'],
  ['patches', 'By patch'],
  ['months', 'By month'],
]

/** Share a read-only snapshot of a game's summary as a link or a picture. */
export function ShareDialog({ game, summary, onClose }: { game: GameConfig; summary: Summary; onClose: () => void }) {
  const customChannels = useGlobalSetting('customChannels')
  const [sections, setSections] = useState<ShareSections>({ items: true, channels: true, patches: true, months: true })
  const data = buildShare(game, summary, {
    taken: todayISO(),
    sections,
    channelName: (k) => channelLabel(game, customChannels, k),
    versions: VERSIONS[game.id],
  })
  return (
    <ShareWindow
      data={data}
      fileName={`${game.shortName.toLowerCase()}-spending-${data.taken}.png`}
      onClose={onClose}
      options={
        <div className="share-options">
          <span className="muted small">Include:</span>
          <label className="small-check">
            <input type="checkbox" checked disabled /> Totals
          </label>
          {LABELS.map(([k, label]) => (
            <label key={k} className="small-check">
              <input type="checkbox" checked={sections[k]} onChange={(e) => setSections({ ...sections, [k]: e.target.checked })} />{' '}
              {label}
            </label>
          ))}
        </div>
      }
    >
      <SharedSnapshot game={game} data={data} />
    </ShareWindow>
  )
}

/**
 * The Share window: a link with the snapshot packed into it, and a picture of the preview.
 * `children` is the read-only preview, exactly what the link shows.
 */
export function ShareWindow({
  data,
  fileName,
  options,
  onClose,
  children,
}: {
  data: SharedData
  fileName: string
  options?: ReactNode
  onClose: () => void
  children: ReactNode
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  const preview = useRef<HTMLDivElement>(null)
  const [link, setLink] = useState('')
  const [status, setStatus] = useState('')
  const json = JSON.stringify(data)

  useEffect(() => {
    dialog.current?.showModal()
  }, [])
  useEffect(() => {
    let live = true
    void encodeShare(JSON.parse(json)).then((code) => {
      if (live) setLink(`${location.origin}${location.pathname}#/shared/${code}`)
    })
    return () => {
      live = false
    }
  }, [json])

  async function copy() {
    await navigator.clipboard.writeText(link)
    setStatus('Link copied.')
  }

  async function savePicture() {
    if (!preview.current) return
    setStatus('Making the picture…')
    const bg = getComputedStyle(document.documentElement).getPropertyValue('--bg').trim()
    const url = await toPng(preview.current, { backgroundColor: bg, pixelRatio: 2 })
    const a = document.createElement('a')
    a.href = url
    a.download = fileName
    a.click()
    setStatus('Picture saved to your downloads.')
  }

  return (
    <dialog ref={dialog} className="share-dialog" onClose={onClose} onCancel={onClose}>
      <div className="share-body">
        <div className="form-head">
          <h2>Share a snapshot</h2>
          <button className="link" onClick={() => dialog.current?.close()}>
            Close
          </button>
        </div>
        <p className="muted small">
          The numbers below are packed into the link itself: nothing is uploaded, and whoever opens it sees this
          read-only page as it is today. Notes and individual purchases are never included.
        </p>
        {options}
        <div className="share-actions">
          <input readOnly value={link} onFocus={(e) => e.target.select()} aria-label="Share link" />
          <button className="primary" onClick={() => void copy()} disabled={!link}>
            Copy link
          </button>
          <button onClick={() => void savePicture()}>Save as picture</button>
        </div>
        {status && <p className="notice small">{status}</p>}
        <div className="share-preview">
          <div ref={preview} className="share-capture">
            {children}
          </div>
        </div>
      </div>
    </dialog>
  )
}
