import { useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { rollSplit, substatTotals, totalRolls } from '../calc/gear'
import { ownerOf, type PieceFacts } from '../calc/loadouts'
import type { Loadout } from '../db/types'
import { gearArt } from '../games/gear/art'
import { Wearers } from './CharacterTiles'
import { canUse, isKnown, offColor, pieceName, setName, slotColumns, type GearGame, type RosterCharacter } from './gearText'

const valueText = (value: number, percent: boolean) => (percent ? `${value.toFixed(1)}%` : value.toLocaleString('en'))

export function StatIcon({ game, id, label }: { game: GearGame; id: string; label: string }) {
  const icon = game.cfg.statIcons[id]
  const src = icon && gearArt(game.gameId, 'icons', icon.file)
  return src ? <img className={icon.ring ? 'stat-icon ring' : 'stat-icon'} src={src} alt={label} /> : <small>{label}</small>
}

/** A stat of a piece: its label and its value as the game shows it. */
function stats({ cfg, recommended }: GearGame, p: PieceFacts) {
  const rolls = rollSplit(cfg, p.substats, p.stars)
  const main = cfg.mains.find((m) => m.id === p.main)
  return {
    main: { id: p.main, label: main?.label ?? p.main, value: main ? valueText(main.max[p.stars], main.percent) : '' },
    subs: p.substats.map((s, i) => {
      const stat = cfg.substats.find((x) => x.id === s.id)
      return { look: recommended?.[s.id] ? 'good-stat' : undefined, rolls: rolls?.[i], id: s.id, label: stat?.label ?? s.id, value: valueText(s.value, !!stat?.percent) }
    }),
  }
}

const rolls = (n?: number) => n && <small title={`${n} ${n === 1 ? 'roll' : 'rolls'}`}>({n})</small>

/** The same on a single piece, as its game writes it. ZZZ has "+2" and leaves out the first roll. */
function PieceRolls({ game, n }: { game: GearGame; n?: number }) {
  if (!game.cfg.upgradesShown) return rolls(n)
  return n && n > 1 ? <small className="piece-upgrades" title={`Upgraded ${n === 2 ? 'once' : `${n - 1} times`}`}>+{n - 1}</small> : null
}

/** A piece as text, for lists: its slot, main stat and substats. */
export function StatLine({ game, piece }: { game: GearGame; piece: PieceFacts }) {
  const { main, subs } = stats(game, piece)
  return (
    <span className="stat-line">
      <b className="unit">
        {game.cfg.slots.find((x) => x.id === piece.slot)?.label}: {main.label} {main.value}
      </b>
      {subs.map((s) => (
        <span key={s.id} className="unit">
          <StatIcon game={game} id={s.id} label={s.label} /> {s.value}
        </span>
      ))}
    </span>
  )
}

/** What the recommended substats of a build add up to. Nothing while it isn't known which those are. */
export function GoodSubstats({ game, pieces }: { game: GearGame; pieces: PieceFacts[] }) {
  const { cfg, recommended = {} } = game
  const totals = substatTotals(cfg, pieces, Object.keys(recommended).filter((id) => recommended[id]))
  if (!totals.length) return null
  const count = totalRolls(totals)
  // One line where it fits. On phones, two halves that wrap as a whole: 3 and 2, never 4 and 1.
  const half = Math.ceil(totals.length / 2)
  return (
    <div className="build-totals">
      <span className="unit">{count === null ? 'Substats' : <><strong>{count}</strong> {count === 1 ? 'substat' : 'substats'}</>}</span>
      <div className="stats">
        {[totals.slice(0, half), totals.slice(half)].map((part, i) => (
          <div key={i}>
            {part.map((t) => {
              const stat = cfg.substats.find((s) => s.id === t.id)!
              return (
                <span key={t.id} className="unit">
                  <StatIcon game={game} id={t.id} label="" /> <span className="stat-name" title={stat.short && stat.label}>{stat.short ?? stat.label}</span> <b>{valueText(t.value, stat.percent)}</b> {rolls(t.rolls)}
                </span>
              )
            })}
          </div>
        ))}
      </div>
    </div>
  )
}

/** A slot's own picture, or its number in a ring where the game only has numbers. */
function SlotIcon({ game, slot, className }: { game: GearGame; slot: string; className?: string }) {
  const src = gearArt(game.gameId, 'icons', game.cfg.slots.find((s) => s.id === slot)?.label ?? '')
  if (src || !game.cfg.numbered) return <img className={className} src={src} alt="" loading="lazy" />
  return (
    <svg className={className ? `${className} slot-number` : 'slot-number'} viewBox="0 0 64 64" aria-hidden="true">
      <circle cx="32" cy="32" r="28" />
      <text x="32" y="44" textAnchor="middle">
        {slot}
      </text>
    </svg>
  )
}

/** For a set the player added: the slot's own icon on a colored tile, or a disc where slots are only numbers. `plain`: without a color. */
export function PlaceholderIcon({ game, style, slot }: { game: GearGame; style: string; slot: string }) {
  if (game.cfg.numbered)
    return (
      <svg className={`set-icon custom ${style} placeholder-disc`} viewBox="0 0 64 64" aria-hidden="true">
        <circle cx="32" cy="32" r="28" />
        <circle cx="32" cy="32" r="9" />
      </svg>
    )
  return <SlotIcon game={game} slot={slot} className={`set-icon custom ${style}`} />
}

/** The icon of one of a set's pieces. Without `slot`, the one the game shows for the set. */
export function SetIcon({ game, set, slot }: { game: GearGame; set: string; slot?: string }) {
  const found = game.sets.find((s) => s.name === set)
  // Not found: one the player deleted.
  if (!found || found.style) return <PlaceholderIcon game={game} style={found?.style ?? 'plain'} slot={slot ?? game.cfg.slots[0].id} />
  const { pieces } = found
  const name = slot ? pieces[slot] : game.cfg.slots.map((s) => pieces[s.id]).find((n) => n)
  return <img className={game.cfg.numbered ? 'set-icon disc' : 'set-icon'} src={name && gearArt(game.gameId, 'pieces', name)} alt="" loading="lazy" />
}

export interface FloatSlot {
  slot: string
  /** Without one: the slot's own picture. */
  piece?: PieceFacts
  /** Its main stat, where that isn't always the same. Taken from the piece when its substats are shown. */
  main?: string
  /** `missed`: the player went on without putting it on. */
  look?: 'done' | 'open' | 'missed'
  /** How it's going, like "equipped". */
  mark?: string
  /** A single piece of another set. */
  off?: boolean
  /** Also shows the substats, when there's room. */
  substats?: boolean
  /** Who else needs it, or was just given it. */
  wearers?: RosterCharacter[]
}

/** The slots in the overlay. How large and how detailed goes by the size of the window, all in the CSS (`.float-slots`). */
export function FloatSlots({ game, slots }: { game: GearGame; slots: FloatSlot[] }) {
  return (
    <ul className="float-slots" style={slotColumns(game.cfg)}>
      {slots.map(({ slot, piece, main: mainId, look, mark, off, substats, wearers }) => {
        const { label, short } = game.cfg.slots.find((s) => s.id === slot) ?? { label: slot, short: slot }
        const main = game.cfg.mains.find((m) => m.id === (mainId ?? (substats ? piece?.main : undefined)))
        return (
          <li key={slot} className={look} style={off && piece ? offColor(game, piece.set) : undefined} aria-current={look === 'open' ? 'step' : undefined}>
            {piece ? <SetIcon game={game} set={piece.set} slot={slot} /> : <SlotIcon game={game} slot={slot} className="slot-icon" />}
            {wearers && wearers.length > 0 && <Wearers game={game} who={wearers} />}
            {main && (
              <span className="corner">
                <StatIcon game={game} id={main.id} label={main.label} />
              </span>
            )}
            <b className={off ? 'brief off' : 'brief'}>
              {mark && (look === 'missed' ? '! ' : look && '✓ ')}
              {short}
            </b>
            <span className="full">
              <b>{label}</b>
              {main && (
                <span>
                  <StatIcon game={game} id={main.id} label="" /> {main.label}
                </span>
              )}
              {piece && <small className={off ? 'off' : undefined}>{setName(game, piece.set)}</small>}
              {mark && <small className="mark">{look && look !== 'missed' ? `✓ ${mark}` : mark}</small>}
            </span>
            {substats && piece && (
              <span className="subs">
                {stats(game, piece).subs.map((s) => (
                  <span key={s.id} className={s.look}>
                    <StatIcon game={game} id={s.id} label={s.label} /> {s.value} <PieceRolls game={game} n={s.rolls} />
                  </span>
                ))}
              </span>
            )}
          </li>
        )
      })}
    </ul>
  )
}

/** A piece like on the game's own card. `used`: the builds that have it. `here`: the build it's shown in. */
export function PieceCard({ game, piece, used, here }: { game: GearGame; piece: PieceFacts; used?: Loadout[]; here?: string }) {
  const { main, subs } = stats(game, piece)
  const only = used?.length === 1 && used[0].id === here
  return (
    <div className="piece-card">
      <div className="top" data-stars={piece.stars}>
        <SetIcon game={game} set={piece.set} slot={piece.slot} />
        <b className="name">{pieceName(game, piece)}</b>
        <small>{game.cfg.slots.find((s) => s.id === piece.slot)?.label}</small>
        <small className="main-name">{main.label}</small>
        <b className="main-value">{main.value}</b>
        <span className="stars" aria-label={game.cfg.numbered ? game.cfg.rarityLabel(piece.stars) : `${piece.stars} stars`}>
          {game.cfg.rarityLabel(piece.stars)}
        </span>
      </div>
      <div className="bottom">
        <span className="level">{game.cfg.levelLabel(game.cfg.maxLevel[piece.stars])}</span>
        <ul>
          {subs.map((s) => (
            <li key={s.id} className={s.look}>
              <StatIcon game={game} id={s.id} label="" />
              {s.label}
              {game.cfg.upgradesShown && <PieceRolls game={game} n={s.rolls} />}
              <b>{s.value}</b>
              {!game.cfg.upgradesShown && <PieceRolls game={game} n={s.rolls} />}
            </li>
          ))}
        </ul>
        {/* Where the pieces have the set's name, it's at the top already. */}
        {!(game.cfg.numbered && isKnown(game, piece.set)) && <b className={isKnown(game, piece.set) ? 'set' : 'set muted'}>{setName(game, piece.set)}</b>}
        {piece.beta && <span className="beta-tag">Beta</span>}
        {used && used.length > 0 && (
          <div className="used">
            <b>{only ? 'Only in this build' : used.length === 1 ? 'Used in 1 build' : `Used in ${used.length} builds`}</b>
            {(only ? [] : used).map((l) => (
              <div key={l.id}>
                {ownerOf(l)}: {l.name}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}

const CARD_WIDTH = 290

/** As long as `.piece-switch.on` takes to slide over (index.css): when the artifact has to stay live, it bounces back the moment it gets there. */
const FLIP_MS = 130

/** Changes an artifact between beta and live. It flips at once, also when that turns out not to be possible: then it bounces back, so the click is seen to have done something. */
function BetaPieceSwitch({ name, beta, onTag }: { name: string; beta: boolean; onTag: () => Promise<void> }) {
  const [trying, setTrying] = useState(false)
  const on = beta || trying
  return (
    <button
      type="button"
      role="switch"
      aria-checked={beta}
      className={on ? 'piece-switch on' : 'piece-switch'}
      aria-label={`${name}: beta`}
      title={beta ? 'Only on the beta. Click to make it live' : 'Live. Click to tag it as beta'}
      onClick={() => {
        if (trying) return
        if (beta) return void onTag()
        setTrying(true)
        void Promise.all([onTag(), new Promise((done) => setTimeout(done, FLIP_MS))]).finally(() => setTrying(false))
      }}
    >
      {on ? 'Beta' : 'Live'}
    </button>
  )
}

/** A piece in a row: its picture with the main stat, and the substats. Its card shows on mouse over. `swap`: with a sign that clicking swaps it. `onTag`: has a switch between beta and live, with the state written in it, instead of the beta tag. `mates`: others in the team who need it too. */
export function PieceBox({ game, piece, used, here, title, swap, onClick, onTag, mates = [] }: { game: GearGame; piece: PieceFacts; used?: Loadout[]; here?: string; title?: string; swap?: boolean; onClick?: (el: HTMLElement) => void; onTag?: () => Promise<void>; mates?: RosterCharacter[] }) {
  const [at, setAt] = useState<{ left: number; top?: number; bottom?: number } | null>(null)
  const { main, subs } = stats(game, piece)
  const open = (el: HTMLElement) => {
    const r = el.getBoundingClientRect()
    const left = Math.max(8, Math.min(document.documentElement.clientWidth - CARD_WIDTH - 8, r.left + r.width / 2 - CARD_WIDTH / 2))
    // On whichever side has more room.
    setAt(window.innerHeight - r.bottom > r.top ? { left, top: r.bottom + 6 } : { left, bottom: window.innerHeight - r.top + 6 })
  }
  const box = (
    <button
      type="button"
      className={canUse(game, piece) ? 'piece-box' : 'piece-box unknown'}
      aria-label={`${pieceName(game, piece)}${mates.length ? `, shared with ${mates.map((c) => c.name).join(', ')}` : ''}${title ? `: ${title}` : ''}`}
      onClick={(e) => {
        setAt(null)
        onClick?.(e.currentTarget)
      }}
      onPointerEnter={(e) => e.pointerType === 'mouse' && open(e.currentTarget)}
      onPointerLeave={() => setAt(null)}
      onFocus={(e) => e.currentTarget.matches(':focus-visible') && open(e.currentTarget)}
      onBlur={() => setAt(null)}
    >
      <span className="art" data-stars={piece.stars}>
        <SetIcon game={game} set={piece.set} slot={piece.slot} />
        {game.cfg.numbered && <span className="piece-number">{piece.slot}</span>}
        <span className="main-stat">
          <StatIcon game={game} id={main.id} label={main.label} />
          {main.value}
        </span>
        {piece.beta && !onTag && <span className="beta-tag">Beta</span>}
      </span>
      <span className="subs">
        {subs.map((s) => (
          <span key={s.id} className={s.look}>
            <StatIcon game={game} id={s.id} label={s.label} />
            {s.value}
            <PieceRolls game={game} n={s.rolls} />
          </span>
        ))}
      </span>
      {swap && (
        <span className="swap-mark">
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="M4 8h15M15 4l4 4-4 4M20 16H5M9 12l-4 4 4 4" />
          </svg>
        </span>
      )}
      {at &&
        createPortal(
          <div className="piece-pop" style={{ width: CARD_WIDTH, ...at }}>
            <PieceCard game={game} piece={piece} used={used} here={here} />
          </div>,
          document.body,
        )}
    </button>
  )
  if (!onTag && !mates.length) return box
  return (
    <div className={onTag ? 'tagged-piece has-switch' : 'tagged-piece'}>
      {box}
      {mates.length > 0 && <Wearers game={game} who={mates} />}
      {onTag && <BetaPieceSwitch name={pieceName(game, piece)} beta={!!piece.beta} onTag={onTag} />}
    </div>
  )
}

/** A slot without a piece. */
export function EmptySlot({ game, slot, children, onClick }: { game: GearGame; slot: string; children: ReactNode; onClick?: (el: HTMLElement) => void }) {
  const inside = (
    <>
      <SlotIcon game={game} slot={slot} />
      <span>{children}</span>
    </>
  )
  const look = 'piece-box empty'
  return onClick ? (
    <button type="button" className={look} onClick={(e) => onClick(e.currentTarget)}>
      {inside}
    </button>
  ) : (
    <div className={look}>{inside}</div>
  )
}
