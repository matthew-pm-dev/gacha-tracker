import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { checkTimer, goodCombos, onlyRobots, robotCombos, type Combo, type TimerCheck } from '../calc/recruit'
import type { Box } from '../calc/recruitscreen'
import { setGameSetting, useGameSettings } from '../db/settings'
import type { RecruitConfig } from '../games/recruit/types'
import type { GameId } from '../games/types'
import { canShareScreen } from '../lib/screen'
import { setNotice } from './notices'
import { RecruitReader, type ReaderState } from './recruitReader'

const MANY = 12 // pools bigger than this start folded

/** What to tell the user, and whether something needs their attention. */
function describe(s: ReaderState, sharing: boolean): { text: string; warn?: boolean; good?: boolean } {
  const which = (slots: number[], tags?: string[]) => slots.map((i) => (tags ? `“${tags[i]}”` : `tag ${i + 1}`)).join(' and ')
  switch (s.kind) {
    case 'idle':
      return { text: `${s.note ?? 'Not sharing.'}${s.tags ? ' These are the last tags it read.' : ''}` }
    case 'starting':
      return { text: 'Getting ready to read. The first time takes a little longer.' }
    case 'nothing':
      return { text: sharing ? 'No job tags on screen. Open a recruitment slot.' : 'No job tags found in that picture.', warn: true }
    case 'paused':
      return { text: 'The picture is paused. Is the game minimized?', warn: true }
    case 'error':
      return { text: s.message, warn: true }
    case 'covered':
      return { text: `Something is covering ${which(s.slots, s.tags)}, probably the mouse. Still using the last clear reading. Move it off the tags to keep reading.`, warn: true }
    case 'unclear':
      return { text: `Can't read ${which(s.slots)}. If the mouse or another window is over the tags, move it away.`, warn: true }
    case 'clear':
      return { text: sharing ? 'Reading the tags. Refresh or switch slots and this follows along.' : 'Read all five tags.', good: true }
  }
}

/** The set the combos are for, or null when there's none to go by. */
const tagsOf = (s: ReaderState) => (s.kind === 'clear' || s.kind === 'covered' || s.kind === 'idle' ? (s.tags ?? null) : null)

/** Nothing is being read, but what was last read stays. */
const toIdle = (old: ReaderState, note?: string): ReaderState => ({ kind: 'idle', note, tags: tagsOf(old) ?? undefined })

/** Reads the recruitment tags off the game's window and lists the combos worth picking. */
export function RecruitHelper({ gameId, cfg }: { gameId: GameId; cfg: RecruitConfig }) {
  const [state, setState] = useState<ReaderState>({ kind: 'idle' })
  const [sharing, setSharing] = useState(false)
  const [forgotten, setForgotten] = useState(false)
  const [timer, setTimer] = useState<string | null>(null)
  const { recruitShow: show } = useGameSettings(gameId)
  const setShow = (change: Partial<typeof show>) => void setGameSetting(gameId, 'recruitShow', { ...show, ...change })
  const view = useRef<HTMLCanvasElement>(null)
  const reader = useRef<RecruitReader | null>(null)

  useEffect(() => {
    const r = new RecruitReader(
      cfg,
      (s) => {
        // The same news every second shouldn't redraw anything.
        setState((old) => (s.kind === 'idle' ? toIdle(old, s.note) : JSON.stringify(old) === JSON.stringify(s) ? old : s))
        if (s.kind === 'idle') setSharing(false)
      },
      (frame, boxes) => view.current && draw(view.current, frame, boxes),
      setForgotten,
      setTimer,
    )
    reader.current = r
    return () => {
      if (r.close()) setNotice('Screen sharing stopped, because you left the Utilities tab.')
    }
  }, [cfg])

  const known = tagsOf(state)
  const key = known?.join()
  const combos = useMemo(() => (key ? goodCombos(cfg, key.split(','), show.threeStars ? cfg.timer.stars[0] : cfg.goodStars) : []), [cfg, key, show.threeStars])
  const robots = useMemo(() => (key && show.robots ? robotCombos(cfg, key.split(',')) : []), [cfg, key, show.robots])
  const anyGood = combos.some((c) => c.stars >= cfg.goodStars)

  // Only for what's on screen now, not for the last tags after sharing stopped.
  const live = state.kind === 'clear' || state.kind === 'covered'
  const check = live && timer ? checkTimer(cfg, timer, { combos: combos.length > 0, robots: robots.length > 0 }) : null
  const setTo = !check ? null : combos.length > 0 ? check.combos === 'wrong' && cfg.timer.label : robots.length > 0 && check.robots === 'wrong' && cfg.robotTimer.label

  // The best combo shows in the browser's tab too, for when the game is in front.
  const best = forgotten ? 'Still sharing your screen?' : state.kind === 'idle' ? null : setTo ? `⚠ Timer ${timer}, set ${setTo}` : anyGood ? `${combos[0].stars}★ ${combos[0].tags.join(' + ')}` : robots.length ? `Robot: ${robots[0].tags.join(' + ')}` : null
  useEffect(() => {
    if (!best) return
    const before = document.title
    document.title = best
    return () => {
      document.title = before
    }
  }, [best])

  const stop = () => {
    reader.current?.stop()
    setState((old) => toIdle(old))
    setSharing(false)
  }
  const message = describe(state, sharing)
  const tags = ('tags' in state && state.tags) || []
  const slots = 'slots' in state ? state.slots : []
  return (
    <section className="recruit">
      <h3>Recruitment helper</h3>
      <p className="hint">
        Reads the job tags off your screen and finds the combos that guarantee a {cfg.goodStars}★ or better. Open a recruitment slot in the game, then share its window. Keep the mouse and other windows off the
        tags. The picture never leaves your device.
      </p>
      <div className="recruit-actions">
        {!canShareScreen() ? null : sharing ? (
          <button onClick={stop}>Stop sharing</button>
        ) : (
          <button className="primary" onClick={async () => setSharing((await reader.current?.start()) ?? false)}>
            Share game window
          </button>
        )}
        <label className="button-like">
          Read a screenshot
          <input
            type="file"
            accept="image/*"
            onChange={(e) => {
              const file = e.target.files?.[0]
              e.target.value = ''
              if (!file) return
              setSharing(false)
              void reader.current?.readFile(file)
            }}
          />
        </label>
      </div>
      <div className="recruit-options">
        <label className="check">
          <input type="checkbox" checked={show.robots} onChange={(e) => setShow({ robots: e.target.checked })} />
          Show robots ({cfg.robotStars}★)
        </label>
        <label className="check">
          <input type="checkbox" checked={show.threeStars} onChange={(e) => setShow({ threeStars: e.target.checked })} />
          Show combos that can give a {cfg.timer.stars[0]}★
        </label>
      </div>
      {!canShareScreen() && <p className="hint">This browser can't share a window (phones can't), but it can read a screenshot.</p>}
      <p role="status" className={`recruit-status${message.warn ? ' warn' : message.good ? ' good' : ''}`}>
        {message.text}
      </p>
      {tags.length > 0 && (
        <ul className="recruit-tags" aria-label="Tags read">
          {tags.map((t, i) => (
            <li key={i} className={slots.includes(i) ? 'odd' : undefined}>
              {t ?? 'Not readable'}
              {slots.includes(i) && t && <small>covered</small>}
            </li>
          ))}
        </ul>
      )}
      {known && (
        <>
          {!anyGood && <p>No combo here guarantees a {cfg.goodStars}★ or better.</p>}
          {combos.length > 0 && (
            <>
              <h4>Set the timer to {cfg.timer.label}</h4>
              <TimerNote timer={timer} live={live} check={check?.combos} setTo={cfg.timer.label} why="With less time these combos aren't guaranteed.">
                Less time loses the guarantee. So does a dropped tag, which happens now and then.
              </TimerNote>
              <ul className="recruit-combos">
                {combos.map((c) => (
                  <ComboRow key={c.tags.join()} combo={c} gives={`${c.stars}★${c.pool.some((o) => o.stars > c.stars) ? ' or better' : ''}`} />
                ))}
              </ul>
            </>
          )}
          {robots.length > 0 && (
            <>
              <h4>For a robot, set the timer to {cfg.robotTimer.label}</h4>
              <TimerNote
                timer={timer}
                live={live && !combos.length}
                check={check?.robots}
                setTo={cfg.robotTimer.label}
                why="Any longer and robots can't come. Any shorter and a tag is likelier to drop."
              >
                Any longer and robots can't come. Less time also works, but makes it likelier that a tag drops.
              </TimerNote>
              <ul className="recruit-combos">
                {robots.map((c) => (
                  <ComboRow key={c.tags.join()} combo={c} gives={onlyRobots(cfg, c) ? 'Robot' : `Robot or ${cfg.goodStars}★`} />
                ))}
              </ul>
            </>
          )}
        </>
      )}
      {forgotten &&
        createPortal(
          <div className="toast ask" role="alert">
            <span className="wraps">Your game window is still being shared. Done recruiting?</span>
            <button className="primary" onClick={stop}>
              Stop sharing
            </button>
            <button onClick={() => reader.current?.keepGoing()}>Keep sharing</button>
          </div>,
          document.body,
        )}
      <details className="recruit-view" hidden={!sharing && !tags.length && state.kind !== 'nothing'}>
        <summary>What the app sees</summary>
        <canvas ref={view} width={960} height={540} />
      </details>
    </section>
  )
}

/** Below a timer heading: whether the game's timer is right, with a warning that can't be missed when it isn't. */
function TimerNote({ timer, live, check, setTo, why, children }: { timer: string | null; live: boolean; check?: TimerCheck; setTo: string; why: string; children: ReactNode }) {
  if (check === 'wrong')
    return (
      <div className="timer-warning" role="alert">
        <b>
          ⚠ The timer is at {timer}. <span className="unit">Set it to {setTo}!</span>
        </b>
        <span>{why}</span>
      </div>
    )
  return (
    <>
      {check === 'right' && <p className="timer-note good">✓ The timer is at {timer}.</p>}
      {live && !timer && <p className="timer-note warn">Can't read the timer. Make sure it's at {setTo}.</p>}
      <p className="hint">{children}</p>
    </>
  )
}

/** One combo: its tags, what it `gives`, and who can come. */
function ComboRow({ combo: c, gives }: { combo: Combo; gives: string }) {
  const operators = (
    <ul className="recruit-pool">
      {c.pool.map((o) => (
        <li key={o.name} className={`stars-${o.stars}`}>
          {o.name} <small>{o.stars}★</small>
        </li>
      ))}
    </ul>
  )
  return (
    <li className={`stars-${c.stars}`}>
      <div className="recruit-head">
        <b>{c.tags.join(' + ')}</b>
        <span className="recruit-stars">{gives}</span>
      </div>
      {c.pool.length > MANY ? (
        <details>
          <summary>{c.pool.length} possible operators</summary>
          {operators}
        </details>
      ) : (
        operators
      )}
    </li>
  )
}

/** The shared picture, with the tags and timer it found outlined. */
function draw(canvas: HTMLCanvasElement, frame: HTMLCanvasElement, boxes: Box[]) {
  const scale = canvas.width / frame.width
  canvas.height = Math.round(frame.height * scale)
  const ctx = canvas.getContext('2d')!
  ctx.drawImage(frame, 0, 0, canvas.width, canvas.height)
  ctx.strokeStyle = getComputedStyle(canvas).getPropertyValue('--accent')
  ctx.lineWidth = 4
  for (const b of boxes) ctx.strokeRect(b.x * scale, b.y * scale, b.w * scale, b.h * scale)
}
