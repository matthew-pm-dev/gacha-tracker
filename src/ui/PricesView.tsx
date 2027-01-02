import { useState } from 'react'
import { OTHER, channelList } from '../calc/channels'
import { findSimilarItems, officialPrice, overrideKey, type ResolvedItem } from '../calc/items'
import { grantsValue } from '../calc/purchase'
import { deleteGameData } from '../db/backup'
import { db } from '../db/db'
import { getGameSetting, getGlobalSetting, setGameSetting, setGlobalSetting, useGameSettings, useGlobalSetting } from '../db/settings'
import { CATEGORY_LABELS, CATEGORY_ORDER, type GameConfig, type ItemCategory } from '../games/types'
import { newId } from '../lib/id'
import { CURRENCIES, HOME_CURRENCY, type CurrencyCode, formatMoney, parseAmount, toInputString } from '../lib/money'
import { SimilarItemsWarning, confirmDuplicate } from './SimilarItems'

interface Props {
  game: GameConfig
  items: ResolvedItem[]
}

/** Editable official price of one item in one currency. Blank = unknown. */
function PriceInput({ game, item, currency }: { game: GameConfig; item: ResolvedItem; currency: CurrencyCode }) {
  const current = officialPrice(item, currency)
  const builtIn = currency === HOME_CURRENCY ? item.defaultPrice : item.defaultOtherPrices[currency]
  const [value, setValue] = useState(current != null ? toInputString(current, currency) : '')

  async function commit() {
    const cents = value.trim() === '' ? null : parseAmount(value, currency)
    if (value.trim() !== '' && cents == null) {
      setValue(current != null ? toInputString(current, currency) : '')
      return
    }
    if (cents === current) return
    if (currency === HOME_CURRENCY && cents == null) {
      setValue(current != null ? toInputString(current, currency) : '') // CAD price is required
      return
    }
    if (item.custom) {
      if (currency === HOME_CURRENCY) await db.customItems.update(item.id, { price: cents! })
      else {
        const other = { ...item.otherPrices }
        if (cents == null) delete other[currency]
        else other[currency] = cents
        await db.customItems.update(item.id, { otherPrices: other })
      }
      return
    }
    const overrides = { ...(await getGameSetting(game.id, 'priceOverrides')) }
    const key = overrideKey(item.id, currency)
    if (cents == null || cents === builtIn) delete overrides[key]
    else overrides[key] = cents
    await setGameSetting(game.id, 'priceOverrides', overrides)
  }

  const changed = !item.custom && builtIn != null && current !== builtIn
  return (
    <span className="price-edit" title={changed ? `Built-in price: ${formatMoney(builtIn, currency)}` : undefined}>
      <input
        className={`money ${changed ? 'changed' : ''}`}
        inputMode="decimal"
        value={value}
        placeholder="—"
        onChange={(e) => setValue(e.target.value)}
        onBlur={commit}
        onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()}
        aria-label={`${item.name} price in ${currency}`}
      />
    </span>
  )
}

function AddItemForm({ game, items, onDone }: { game: GameConfig; items: ResolvedItem[]; onDone: () => void }) {
  const [name, setName] = useState('')
  const [category, setCategory] = useState<ItemCategory>('bundle')
  // What the item gives: one line per currency (bundles can give a mix).
  const [gives, setGives] = useState([{ key: newId(), amount: '', currencyId: game.primaryCurrency }])
  const setGive = (key: string, patch: Partial<(typeof gives)[number]>) =>
    setGives(gives.map((g) => (g.key === key ? { ...g, ...patch } : g)))
  const unused = game.currencies.find((c) => !gives.some((g) => g.currencyId === c.id))?.id ?? game.primaryCurrency
  const grants: Record<string, number> = {}
  for (const g of gives) {
    const n = Number(g.amount.replace(/[,\s]/g, '')) || 0
    if (n) grants[g.currencyId] = (grants[g.currencyId] ?? 0) + n
  }
  const [prices, setPrices] = useState<Record<CurrencyCode, string>>({ CAD: '', JPY: '', USD: '' })
  const [error, setError] = useState('')
  const similar = findSimilarItems(items, {
    name,
    price: parseAmount(prices.CAD, HOME_CURRENCY),
    grants,
  })

  async function save(e: React.FormEvent) {
    e.preventDefault()
    const cad = parseAmount(prices.CAD, HOME_CURRENCY)
    if (!name.trim() || cad == null) return setError('Give the item a name and its official CAD price.')
    const otherPrices: Partial<Record<CurrencyCode, number>> = {}
    for (const c of CURRENCIES) {
      if (c === HOME_CURRENCY || !prices[c].trim()) continue
      const v = parseAmount(prices[c], c)
      if (v == null) return setError(`The ${c} price isn't a valid number.`)
      otherPrices[c] = v
    }
    if (!confirmDuplicate(similar)) return
    await db.customItems.put({
      id: `custom-${newId()}`,
      gameId: game.id,
      name: name.trim(),
      category,
      price: cad,
      otherPrices,
      grants,
      durationDays: category === 'subscription' ? 30 : undefined,
    })
    onDone()
  }

  return (
    <form className="card add-item" onSubmit={save}>
      <div className="row">
        <label className="grow">
          Name
          <input value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Anniversary bundle" autoFocus />
        </label>
        <label className="narrow">
          Type
          <select value={category} onChange={(e) => setCategory(e.target.value as ItemCategory)}>
            {CATEGORY_ORDER.map((c) => (
              <option key={c} value={c}>
                {CATEGORY_LABELS[c]}
              </option>
            ))}
          </select>
        </label>
        <div className="gives">
          <span className="field-label">Gives</span>
          {gives.map((g, i) => (
            <span className="input-pair" key={g.key}>
              <input
                inputMode="numeric"
                value={g.amount}
                onChange={(e) => setGive(g.key, { amount: e.target.value })}
                placeholder="1600"
                aria-label="Amount it gives"
              />
              <select value={g.currencyId} onChange={(e) => setGive(g.key, { currencyId: e.target.value })} aria-label="Currency it gives">
                {game.currencies.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
              {i === gives.length - 1 ? (
                <button
                  type="button"
                  className="icon-btn"
                  title="It also gives something else"
                  onClick={() => setGives([...gives, { key: newId(), amount: '', currencyId: unused }])}
                >
                  +
                </button>
              ) : (
                <span className="icon-btn-space" />
              )}
              {gives.length > 1 && (
                <button
                  type="button"
                  className="icon-btn"
                  title="Remove this line"
                  onClick={() => setGives(gives.filter((x) => x.key !== g.key))}
                >
                  ×
                </button>
              )}
            </span>
          ))}
        </div>
      </div>
      <div className="row">
        {CURRENCIES.map((c) => (
          <label key={c}>
            Official price ({c}){c === HOME_CURRENCY ? '' : ', optional'}
            <input
              inputMode="decimal"
              value={prices[c]}
              onChange={(e) => setPrices({ ...prices, [c]: e.target.value })}
              placeholder={c === 'JPY' ? '1840' : '19.99'}
            />
          </label>
        ))}
      </div>
      <SimilarItemsWarning matches={similar} />
      {error && <p className="error">{error}</p>}
      <div className="actions">
        <span className="spacer" />
        <button type="button" onClick={onDone}>
          Cancel
        </button>
        <button type="submit" className="primary">
          Add item
        </button>
      </div>
    </form>
  )
}

export function PricesView({ game, items }: Props) {
  const settings = useGameSettings(game.id)
  const primary = game.currencies.find((c) => c.id === game.primaryCurrency)!
  const [adding, setAdding] = useState(false)
  const customChannels = useGlobalSetting('customChannels')
  const isCustomChannel = (id: string) => customChannels.some((c) => c.id === id)

  async function removeChannel(id: string, name: string) {
    if (!confirm(`Remove "${name}" from the channel list (for all games)? Past purchases keep it.`)) return
    const list = await getGlobalSetting('customChannels')
    await setGlobalSetting('customChannels', list.map((c) => (c.id === id ? { ...c, hidden: true } : c)))
  }

  async function toggleHidden(item: ResolvedItem, hidden: boolean) {
    const id = item.id
    if (item.retired) {
      // Retired items start hidden: showing one again adds it to shownItems.
      const shown = settings.shownItems.filter((x) => x !== id)
      await setGameSetting(game.id, 'shownItems', hidden ? shown : [...shown, id])
      if (!hidden) await setGameSetting(game.id, 'hiddenItems', settings.hiddenItems.filter((x) => x !== id))
      return
    }
    const list = settings.hiddenItems.filter((x) => x !== id)
    await setGameSetting(game.id, 'hiddenItems', hidden ? [...list, id] : list)
  }

  const [deleted, setDeleted] = useState<number | null>(null)

  async function deleteGame() {
    const count = await db.purchases.where('gameId').equals(game.id).count()
    if (!confirm(`Delete all ${game.name} data: ${count} purchases, your added items and this game's settings?\n\nA restore point is taken first, so this can be undone from Backups & settings.`)) return
    setDeleted(await deleteGameData(game.id, game.name))
  }

  async function removeCustom(item: ResolvedItem) {
    if (!confirm(`Remove "${item.name}" from the item list? Past purchases keep it.`)) return
    await db.customItems.delete(item.id)
  }

  async function setChannelCurrency(channelId: string, currency: CurrencyCode) {
    await setGameSetting(game.id, 'channelCurrency', { ...settings.channelCurrency, [channelId]: currency })
  }

  return (
    <div className="prices">
      <section className="game-settings">
        <h3>Tracking settings</h3>
        <div className="row">
          <label>
            Started playing
            <input
              type="date"
              value={settings.startDate ?? ''}
              onChange={(e) => setGameSetting(game.id, 'startDate', e.target.value || null)}
            />
            <small className="muted">For per-day averages (the Summary can switch to first purchase). Blank = first purchase.</small>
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

      <h3>Channels</h3>
      <p className="hint">
        The currency each channel starts in when you add a purchase. Set the Top-Up Center to JPY if you always buy there
        through a VPN.
      </p>
      <div className="wide">
        <table className="data channels">
          <tbody>
            {channelList(game, customChannels).map((c) => (
              <tr key={c.id}>
                <td>{c.name}</td>
                <td>
                  <select
                    value={settings.channelCurrency[c.id] ?? c.defaultCurrency}
                    onChange={(e) => setChannelCurrency(c.id, e.target.value as CurrencyCode)}
                    aria-label={`Default currency for ${c.name}`}
                  >
                    {CURRENCIES.map((cur) => (
                      <option key={cur}>{cur}</option>
                    ))}
                  </select>
                </td>
                <td className="muted small">
                  {c.official
                    ? 'Official prices, amount paid filled in'
                    : c.id === OTHER
                      ? 'Asks where you bought it, and can add it to this list'
                      : 'Prices vary, enter what you paid'}
                </td>
                <td>
                  {isCustomChannel(c.id) && (
                    <button className="link danger" onClick={() => removeChannel(c.id, c.name)}>
                      Remove
                    </button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="section-head">
        <h3>Items and official prices</h3>
        {!adding && (
          <button className="primary" onClick={() => setAdding(true)}>
            <span className="text-sign">+</span> Add item
          </button>
        )}
      </div>
      {adding && <AddItemForm game={game} items={items} onDone={() => setAdding(false)} />}
      <p className="hint">
        Official store prices{game.addsSalesTax ? ' (CAD before tax)' : ''}. CAD is the baseline discounts are measured
        against; JPY and USD fill in the amount paid on official channels. Blank means unknown: the app then remembers
        what you paid last time. Changing a price only affects new purchases. Changed prices are highlighted (hover to
        see the built-in one).
      </p>
      <div className="wide">
        <table className="data">
          <thead>
            <tr>
              <th>Item</th>
              <th className="n">{primary.name}</th>
              {CURRENCIES.map((c) => (
                <th key={c}>{c}</th>
              ))}
              <th>Show</th>
              <th />
            </tr>
          </thead>
          {CATEGORY_ORDER.map((cat) => {
            const rows = items.filter((i) => i.category === cat && !i.paidWith)
            if (!rows.length) return null
            return (
              <tbody key={cat}>
                <tr className="group">
                  <td colSpan={4 + CURRENCIES.length}>{CATEGORY_LABELS[cat]}</td>
                </tr>
                {rows.map((i) => (
                  <tr key={i.id} className={i.hidden ? 'dim' : ''}>
                    <td className="indent">
                      {i.name}
                      {i.custom && <span className="tag">custom</span>}
                      {i.retired && <span className="tag" title="Sold once; hidden from the purchase form unless you tick it">one-off</span>}
                    </td>
                    <td className="n">
                      {grantsValue(game, i.grants) > 0 || Object.keys(i.grants).length === 0
                        ? grantsValue(game, i.grants).toLocaleString('en-CA')
                        : Object.entries(i.grants)
                            .map(([id, n]) => `${n.toLocaleString('en-CA')} ${game.currencies.find((c) => c.id === id)?.name ?? id}`)
                            .join(', ')}
                      {i.firstTimeGrants && (
                        <span className="muted small"> / {grantsValue(game, i.firstTimeGrants).toLocaleString('en-CA')} first</span>
                      )}
                    </td>
                    {CURRENCIES.map((c) => (
                      <td key={c}>
                        <PriceInput key={`${c}:${officialPrice(i, c) ?? ''}`} game={game} item={i} currency={c} />
                      </td>
                    ))}
                    <td>
                      <input
                        type="checkbox"
                        checked={!i.hidden}
                        onChange={(e) => toggleHidden(i, !e.target.checked)}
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
      </div>

      {[...new Set(items.filter((i) => i.paidWith).map((i) => i.paidWith!))].map((cur) => {
        const name = game.currencies.find((c) => c.id === cur)?.name ?? cur
        return (
          <section key={cur}>
            <h3>Bought with {name}s</h3>
            <p className="hint">Bought in game with {name}s, using the "Spend {name}s" button. Costs are in {name}s.</p>
            <div className="wide">
              <table className="data">
                <thead>
                  <tr>
                    <th>Item</th>
                    <th className="n">{name}s</th>
                    <th className="n">{primary.name}</th>
                    <th>Show</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {items
                    .filter((i) => i.paidWith === cur)
                    .map((i) => (
                      <tr key={i.id} className={i.hidden ? 'dim' : ''}>
                        <td>
                          {i.name}
                          {i.custom && <span className="tag">custom</span>}
                        </td>
                        <td className="n">{i.price.toLocaleString('en-CA')}</td>
                        <td className="n">{Object.keys(i.grants).length ? grantsValue(game, i.grants).toLocaleString('en-CA') : 'not set yet'}</td>
                        <td>
                          <input
                            type="checkbox"
                            checked={!i.hidden}
                            onChange={(e) => toggleHidden(i, !e.target.checked)}
                            aria-label={`Show ${i.name} in the list`}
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
              </table>
            </div>
          </section>
        )
      })}

      <section className="danger-zone">
        <h3>Delete {game.shortName} data</h3>
        <p className="muted small">
          Deletes all {game.name} purchases, the items you added and this game's settings. Other games aren't
          touched. A restore point is taken first, so it can be undone on the Backups &amp; settings page.
        </p>
        <button className="danger" onClick={() => void deleteGame()}>
          Delete all {game.shortName} data…
        </button>
        {deleted != null && <p className="notice small">Deleted {deleted} purchases.</p>}
      </section>
    </div>
  )
}
