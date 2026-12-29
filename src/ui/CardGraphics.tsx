import { useState, type CSSProperties, type MouseEventHandler, type ReactNode } from 'react'
import { setGlobalSetting } from '../db/settings'
import { ART_DIM, clampDim, type CardGraphicsSetting } from '../games/cardart'

/** The usual brightness icons: a small sun with dots for dim, a big one with rays for bright. */
function Sun({ bright = false }: { bright?: boolean }) {
  return (
    <svg className={bright ? 'sun bright' : 'sun'} viewBox="0 0 24 24" aria-hidden="true">
      <circle cx="12" cy="12" r={bright ? 5 : 3.5} />
      <path d={bright ? 'M12 1.5v2.5M12 20v2.5M1.5 12h2.5M20 12h2.5M4.6 4.6l1.7 1.7M17.7 17.7l1.7 1.7M4.6 19.4l1.7-1.7M17.7 6.3l1.7-1.7' : 'M12 5v0M12 19v0M5 12v0M19 12v0M7 7v0M17 17v0M7 17v0M17 7v0'} />
    </svg>
  )
}

/**
 * The Overview's cards with, right above them, the switch for the art behind them and a gear for its brightness. The
 * controls sit in the space that's there anyway, so they don't push the cards down.
 */
export function CardGraphics({ graphics, onClickCapture, children }: { graphics: CardGraphicsSetting; onClickCapture?: MouseEventHandler; children: ReactNode }) {
  // While the slider moves, only this changes. Saving every step would redo the whole page each time.
  const [draft, setDraft] = useState<number | null>(null)
  const dim = clampDim(draft ?? graphics.dim)
  /** 0 to 100, full being the least dim. */
  const brightness = Math.round(((ART_DIM.max - dim) / (ART_DIM.max - ART_DIM.min)) * 100)
  const save = () => {
    if (dim !== graphics.dim) void setGlobalSetting('cardGraphics', { ...graphics, dim })
  }
  return (
    <div className="card-area" style={{ '--card-dim': `${dim}%` } as CSSProperties} onClickCapture={onClickCapture}>
      <div className="card-graphics">
        <button type="button" role="switch" aria-checked={graphics.on} className="switch" title="Pictures behind the cards" onClick={() => void setGlobalSetting('cardGraphics', { dim, on: !graphics.on })}>
          Graphics
          <span className="track" aria-hidden="true" />
        </button>
        <button type="button" className="graphics-gear" aria-label="Graphics settings" title="Brightness of the pictures" disabled={!graphics.on} popoverTarget="graphics-settings">
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <circle cx="12" cy="12" r="6.5" />
            <circle cx="12" cy="12" r="2.5" />
            <path d="M12 5.5V2.5M12 18.5v3M5.5 12h-3M18.5 12h3M7.400 7.400L5.300 5.300M16.600 16.600l2.100 2.100M7.400 16.600l-2.100 2.100M16.600 7.400l2.100-2.100" />
          </svg>
        </button>
      </div>
      <div id="graphics-settings" popover="auto" className="popover graphics-settings">
        <Sun />
        <input
          type="range"
          aria-label="Brightness of the pictures"
          min={ART_DIM.min}
          max={ART_DIM.max}
          value={ART_DIM.min + ART_DIM.max - dim}
          aria-valuetext={`${brightness}%`}
          onChange={(e) => setDraft(ART_DIM.min + ART_DIM.max - Number(e.target.value))}
          onPointerUp={save}
          onKeyUp={save}
          onBlur={save}
        />
        <Sun bright />
      </div>
      {children}
    </div>
  )
}
