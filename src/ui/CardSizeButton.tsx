import { CARD_ROWS, CARD_SIZES } from '../calc/eventcards'
import { setGlobalSetting, useGlobalSetting } from '../db/settings'

/** How long the Overview's event cards get, in a small window under its button. */
export function CardSizeButton() {
  const size = useGlobalSetting('eventCardSize')
  return (
    <>
      <button type="button" className="card-size-button" popoverTarget="card-size">
        Card size
      </button>
      <div id="card-size" popover="auto" className="popover card-size">
        <label>
          Events on a card
          <select value={size.rows} onChange={(e) => void setGlobalSetting('eventCardSize', { ...size, rows: Number(e.target.value) })}>
            {CARD_SIZES.map((n) => (
              <option key={n} value={n}>
                {size.fixed ? 'At most' : 'About'} {n}
                {n === CARD_ROWS ? ' (default)' : ''}
              </option>
            ))}
          </select>
        </label>
        <label className="check">
          <input type="checkbox" checked={size.fixed} onChange={(e) => void setGlobalSetting('eventCardSize', { ...size, fixed: e.target.checked })} />
          Never go past it
        </label>
        <p className={size.fixed ? 'warn' : undefined}>
          {size.fixed ? '⚠ Events ending soon can be left out when a card is full. The main story, stamina bonuses and pinned events always show.' : 'Cards get longer when needed for pinned events, stamina bonuses and anything ending within 7 days.'}
        </p>
      </div>
    </>
  )
}
