// Records something bought inside the game with a game currency (HI3 B-Chips): a battle
// pass, a bundle. Stored as a purchase with `paidWith`, so it costs no money of its own.
import { useEffect, useRef, useState } from 'react'
import { limitReached, type ResolvedItem } from '../calc/items'
import { currencyBalance, grantsValue, lineGrants } from '../calc/purchase'
import { patchOn } from '../calc/patches'
import { recentPatches } from '../calc/summary'
import { db } from '../db/db'
import type { Purchase, PurchaseLine } from '../db/types'
import { CATEGORY_LABELS, type GameConfig, type ItemCategory } from '../games/types'
import { VERSIONS } from '../games/versions'
import { formatDate, todayISO } from '../lib/dates'
import { newId } from '../lib/id'

const NEW = '__new'
const NEW_CATEGORIES: ItemCategory[] = ['bundle', 'battlepass', 'other']

interface Props {
  game: GameConfig
  /** The game currency being spent, e.g. 'bchip'. */
  currencyId: string
  items: ResolvedItem[]
  purchases: Purchase[]
  existing?: Purchase
  onClose: () => void
  onSaved: (saved: Purchase, previous?: Purchase) => void
  onDeleted: (deleted: Purchase) => void
}

export function SpendForm({ game, currencyId, items, purchases, existing, onClose, onSaved, onDeleted }: Props) {
  const cur = game.currencies.find((c) => c.id === currencyId)!
  const choices = items.filter((i) => i.paidWith === currencyId && (!i.hidden || i.id === existing?.lines[0]?.itemId))
  const line0 = existing?.lines[0]
  const [date, setDate] = useState(existing?.date ?? todayISO())
  const [itemId, setItemId] = useState(line0 ? (choices.some((i) => i.id === line0.itemId) ? line0.itemId : NEW) : '')
  const [qty, setQty] = useState(line0?.qty ?? 1)
  const [newName, setNewName] = useState(line0 && itemId === NEW ? line0.name : '')
  const [newCategory, setNewCategory] = useState<ItemCategory>(line0?.category ?? 'bundle')
  const [newCost, setNewCost] = useState(line0 && itemId === NEW ? String(line0.unitPrice) : '')
  const [newGives, setNewGives] = useState(line0 && itemId === NEW ? String(Object.values(line0.grants)[0] ?? '') : '')
  const [newGivesId, setNewGivesId] = useState(Object.keys(line0?.grants ?? {})[0] ?? game.primaryCurrency)
  const [saveItem, setSaveItem] = useState(true)
  const [spentTyped, setSpentTyped] = useState<string | null>(existing ? String(existing.paidAmount) : null)
  const [patchTyped, setPatchTyped] = useState<string | null>(existing ? existing.patch : null)
  const [note, setNote] = useState(existing?.note ?? '')
  const [error, setError] = useState('')
  const first = useRef<HTMLSelectElement>(null)
  useEffect(() => first.current?.focus(), [])

  const item = choices.find((i) => i.id === itemId)
  const patch = patchTyped ?? patchOn(VERSIONS[game.id], date) ?? recentPatches(purchases)[0] ?? ''
  const unitCost = item ? item.price : Number(newCost) || 0
  const spentInput = spentTyped ?? (unitCost ? String(unitCost * qty) : '')
  const balance = currencyBalance(
    purchases.filter((p) => p.id !== existing?.id),
    currencyId,
  )

  let built: PurchaseLine | null = null
  if (item) {
    // Editing keeps the cost it had, unless the item changed.
    const keep = line0 && line0.itemId === item.id
    built = { itemId: item.id, name: item.name, category: item.category, qty, unitPrice: keep ? line0.unitPrice : item.price, firstTimeDouble: false, grants: lineGrants(item, qty, false) }
  } else if (itemId === NEW && newName.trim() && Number(newCost) > 0) {
    const gives = Number(newGives) || 0
    built = {
      itemId: line0 && itemId === NEW ? line0.itemId : `adhoc-${newId()}`,
      name: newName.trim(),
      category: newCategory,
      qty,
      unitPrice: Number(newCost),
      firstTimeDouble: false,
      grants: gives ? { [newGivesId]: gives * qty } : {},
    }
  }
  const spent = Number(spentInput)
  const gives = built ? grantsValue(game, built.grants) : 0
  const primary = game.currencies.find((c) => c.id === game.primaryCurrency)!

  // Warnings: they explain, but never stop the save (records can be incomplete, and event
  // bundles can look like a limited one).
  const after = balance - (Number.isFinite(spent) ? spent : 0)
  const overspend = built != null && after < 0
  const others = purchases.filter((p) => p.id !== existing?.id)
  const limitHits = item?.limit ? limitReached(item, date, others) : []
  const period = item?.limit?.per === 'week' ? 'week (from Monday)' : 'month'
  const overspendText = `This leaves ${(-after).toLocaleString('en-CA')} ${cur.name}s short. ${cur.name}s can only be bought, so a ${cur.name} purchase may be missing from your records.`
  const limitText = limitHits.length
    ? `${item!.name} is limited to ${item!.limit!.count} per ${period}, and you already bought it on ${limitHits.map((p) => formatDate(p.date)).join(', ')}. An event bundle with the same contents is fine.`
    : ''

  async function save(e: React.FormEvent) {
    e.preventDefault()
    if (!built) return setError(itemId === NEW ? 'Give the new item a name and its cost.' : 'Choose what you bought.')
    if (!Number.isInteger(spent) || spent < 0) return setError(`Enter how many ${cur.name}s it cost.`)
    if (overspend && !confirm(`${overspendText}\n\nSave anyway?`)) return
    if (limitText && !confirm(`${limitText}\n\nSave anyway?`)) return
    let line = built
    if (itemId === NEW && saveItem && line.itemId.startsWith('adhoc-')) {
      const id = `custom-${newId()}`
      const per = Object.fromEntries(Object.entries(line.grants).map(([k, n]) => [k, n / line.qty]))
      await db.customItems.put({ id, gameId: game.id, name: line.name, category: line.category, price: line.unitPrice, paidWith: currencyId, grants: per })
      line = { ...line, itemId: id }
    }
    const now = new Date().toISOString()
    const saved: Purchase = {
      id: existing?.id ?? newId(),
      gameId: game.id,
      date,
      channelId: 'ingame',
      patch: patch.trim(),
      note: note.trim(),
      gift: false,
      paidAmount: spent,
      paidCurrency: 'CAD',
      fxRate: null,
      fxDate: null,
      fxFee: 0,
      bankAmount: null,
      bonusGrants: {},
      paidWith: currencyId,
      lines: [line],
      createdAt: existing?.createdAt ?? now,
      updatedAt: now,
    }
    await db.purchases.put(saved)
    onSaved(saved, existing)
  }

  async function remove() {
    if (!existing) return
    await db.purchases.delete(existing.id)
    onDeleted(existing)
  }

  return (
    <form className="purchase-form" onSubmit={save}>
      <div className="form-head">
        <div>
          <h2>{existing ? `Edit ${cur.name} spend` : `Spend ${cur.name}s`}</h2>
          <input type="date" className="date-input" value={date} max={todayISO()} onChange={(e) => e.target.value && setDate(e.target.value)} aria-label="Date" />
        </div>
        <button type="button" className="icon" onClick={onClose} aria-label="Close">
          ✕
        </button>
      </div>
      <p className="hint">
        Something bought in game with {cur.name}s. It costs no money of its own: that was counted when you bought the {cur.name}s.
        You have <b>{balance.toLocaleString('en-CA')}</b> {cur.name}s{date !== todayISO() ? ' today' : ''}.
      </p>

      <div className="row">
        <select ref={first} className="grow" value={itemId} onChange={(e) => { setItemId(e.target.value); setSpentTyped(null) }} aria-label="Item">
          <option value="">Choose what you bought…</option>
          {choices.map((i) => (
            <option key={i.id} value={i.id}>
              {i.name} · {i.price.toLocaleString('en-CA')} {cur.name}s
            </option>
          ))}
          <option value={NEW}>＋ New item (not in the list)…</option>
        </select>
        <input className="qty" type="number" min={1} value={qty} onChange={(e) => { setQty(Math.max(1, Number(e.target.value) || 1)); setSpentTyped(null) }} aria-label="Quantity" title="Quantity" />
      </div>
      {itemId === NEW && (
        <div className="custom-item">
          <div className="row">
            <label className="grow">
              Name
              <input value={newName} onChange={(e) => setNewName(e.target.value)} placeholder="e.g. Supply card bundle" autoFocus />
            </label>
            <label className="narrow">
              Type
              <select value={newCategory} onChange={(e) => setNewCategory(e.target.value as ItemCategory)}>
                {NEW_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {CATEGORY_LABELS[c]}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <div className="row">
            <label>
              Cost ({cur.name}s)
              <input inputMode="numeric" value={newCost} onChange={(e) => { setNewCost(e.target.value); setSpentTyped(null) }} placeholder="1280" />
            </label>
            <label>
              Gives (optional)
              <span className="input-pair">
                <input inputMode="numeric" value={newGives} onChange={(e) => setNewGives(e.target.value)} placeholder="0" />
                <select value={newGivesId} onChange={(e) => setNewGivesId(e.target.value)} aria-label="Currency it gives">
                  {game.currencies.filter((c) => c.id !== currencyId).map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </span>
            </label>
          </div>
          {!existing && (
            <label className="check">
              <input type="checkbox" checked={saveItem} onChange={(e) => setSaveItem(e.target.checked)} />
              Save to the item list for next time
            </label>
          )}
        </div>
      )}

      <div className="row">
        <label>
          {cur.name}s spent
          <input inputMode="numeric" value={spentInput} onChange={(e) => setSpentTyped(e.target.value)} placeholder="1280" />
        </label>
        <label className="narrow">
          Patch
          <input value={patch} onChange={(e) => setPatchTyped(e.target.value)} placeholder="e.g. 8.6" />
        </label>
        <label className="grow">
          Note
          <input value={note} onChange={(e) => setNote(e.target.value)} placeholder="Optional" />
        </label>
      </div>

      <div className="preview">
        {built ? (
          <span>
            −<b>{(spent || 0).toLocaleString('en-CA')}</b> {cur.name}s
            {gives > 0 && (
              <>
                {' '}
                · +<b>{gives.toLocaleString('en-CA')}</b> {primary.name} ({(gives / game.pullCost).toFixed(1)} pulls)
              </>
            )}
          </span>
        ) : (
          <span className="muted">Choose what you bought.</span>
        )}
      </div>

      {(overspend || limitText) && (
        <div className="similar" role="status">
          {overspend && <span>{overspendText}</span>}
          {limitText && <span>{limitText}</span>}
          <span className="muted small">You can still save it.</span>
        </div>
      )}
      {error && <p className="error">{error}</p>}
      <div className="actions">
        {existing && (
          <button type="button" className="danger" onClick={remove}>
            Delete
          </button>
        )}
        <span className="spacer" />
        <button type="button" onClick={onClose}>
          Cancel
        </button>
        <button type="submit" className="primary">
          {existing ? 'Save changes' : 'Add'}
        </button>
      </div>
    </form>
  )
}
