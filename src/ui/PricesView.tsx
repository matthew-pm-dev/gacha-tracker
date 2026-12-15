import { useState } from 'react'
import type { ResolvedItem } from '../calc/items'
import { grantsValue } from '../calc/purchase'
import { db } from '../db/db'
import { getGameSetting, setGameSetting, useGameSettings } from '../db/settings'
import { CATEGORY_LABELS, CATEGORY_ORDER, type GameConfig } from '../games/types'
import { HOME_CURRENCY, formatMoney, parseAmount, toInputString } from '../lib/money'

interface Props {
  game: GameConfig
  items: ResolvedItem[]
}

function PriceInput({ game, item }: { game: GameConfig; item: ResolvedItem }) {
  const [value, setValue] = useState(toInputString(item.price, HOME_CURRENCY))
  const overridden = item.price !== item.defaultPrice

  async function commit() {
    const cents = parseAmount(value, HOME_CURRENCY)
    if (cents == null) {
      setValue(toInputString(item.price, HOME_CURRENCY))
      return
    }
    if (item.custom) {
      await db.customItems.update(item.id, { price: cents })
      return
    }
    const overrides = { ...(await getGameSetting(game.id, 'priceOverrides')) }
    if (cents === item.defaultPrice) delete overrides[item.id]
    else overrides[item.id] = cents
    await setGameSetting(game.id, 'priceOverrides', overrides)
  }

  return (
    <span className="price-edit">
      <input
        className="money"
        inputMode="decimal"
        value={value}
        onChange={(e) => setValue(e.target.value)}
        onBlur={commit}
        onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()}
      />
      {overridden && !item.custom && (
        <span className="muted small" title="Built-in price">
          was {formatMoney(item.defaultPrice)}
        </span>
      )}
    </span>
  )
}

export function PricesView({ game, items }: Props) {
  const settings = useGameSettings(game.id)
  const primary = game.currencies.find((c) => c.id === game.primaryCurrency)!

  async function toggleHidden(id: string, hidden: boolean) {
    const list = settings.hiddenItems.filter((x) => x !== id)
    await setGameSetting(game.id, 'hiddenItems', hidden ? [...list, id] : list)
  }

  async function removeCustom(item: ResolvedItem) {
    if (!confirm(`Remove "${item.name}" from the item list? Past purchases keep it.`)) return
    await db.customItems.delete(item.id)
  }

  return (
    <div className="prices">
      <section className="game-settings">
        <h3>Tracking settings</h3>
        <div className="row">
          <label>
            Tracking start date
            <input
              type="date"
              value={settings.startDate ?? ''}
              onChange={(e) => setGameSetting(game.id, 'startDate', e.target.value || null)}
            />
            <small className="muted">Used for per-day averages. Blank = first purchase.</small>
          </label>
          <label>
            First-time doubles last reset
            <input
              type="date"
              value={settings.doubleResetDate ?? ''}
              onChange={(e) => setGameSetting(game.id, 'doubleResetDate', e.target.value || null)}
            />
            <small className="muted">Set this when the game resets the top-up bonus (e.g. anniversary).</small>
          </label>
          {game.addsSalesTax && (
            <label>
              Sales tax on official prices (%)
              <input
                type="number"
                step="0.001"
                min={0}
                value={settings.salesTaxRate * 100}
                onChange={(e) => setGameSetting(game.id, 'salesTaxRate', (Number(e.target.value) || 0) / 100)}
              />
            </label>
          )}
        </div>
      </section>

      <h3>Item prices ({HOME_CURRENCY})</h3>
      <p className="hint">
        These are official store prices{game.addsSalesTax ? ' before tax' : ''}: the baseline discounts are measured
        against. Changing a price only affects new purchases. Hidden items stay in your history but leave the dropdown.
      </p>
      <table className="data">
        <thead>
          <tr>
            <th>Item</th>
            <th className="n">{primary.name}</th>
            <th>Price</th>
            <th>Show</th>
            <th />
          </tr>
        </thead>
        {CATEGORY_ORDER.map((cat) => {
          const rows = items.filter((i) => i.category === cat)
          if (!rows.length) return null
          return (
            <tbody key={cat}>
              <tr className="group">
                <td colSpan={5}>{CATEGORY_LABELS[cat]}</td>
              </tr>
              {rows.map((i) => (
                <tr key={i.id} className={i.hidden ? 'dim' : ''}>
                  <td className="indent">
                    {i.name}
                    {i.custom && <span className="tag">custom</span>}
                  </td>
                  <td className="n">
                    {grantsValue(game, i.grants).toLocaleString('en-CA')}
                    {i.firstTimeGrants && (
                      <span className="muted small"> / {grantsValue(game, i.firstTimeGrants).toLocaleString('en-CA')} first</span>
                    )}
                  </td>
                  <td>
                    <PriceInput key={i.price} game={game} item={i} />
                  </td>
                  <td>
                    <input
                      type="checkbox"
                      checked={!i.hidden}
                      disabled={i.retired}
                      onChange={(e) => toggleHidden(i.id, !e.target.checked)}
                      aria-label={`Show ${i.name} in the dropdown`}
                    />
                  </td>
                  <td>
                    {i.custom && (
                      <button className="link danger" onClick={() => removeCustom(i)}>
                        Remove
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          )
        })}
      </table>
      <p className="hint">To add a new bundle, choose “Something else…” when adding a purchase and tick “Save to item list”.</p>
    </div>
  )
}
