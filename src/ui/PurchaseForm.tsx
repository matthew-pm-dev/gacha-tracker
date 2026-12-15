import { useEffect, useMemo, useRef, useState } from 'react'
import type { ResolvedItem } from '../calc/items'
import { grantsValue, lineGrants, purchaseAmounts, taxedPrice } from '../calc/purchase'
import { doubleStatus, recentPatches } from '../calc/summary'
import { db } from '../db/db'
import { getGameSetting, setGameSetting, useGameSettings, useGlobalSetting } from '../db/settings'
import type { Purchase, PurchaseLine } from '../db/types'
import { CATEGORY_LABELS, CATEGORY_ORDER, type GameConfig, type ItemCategory } from '../games/types'
import { formatDate, todayISO } from '../lib/dates'
import { getRate } from '../lib/fx'
import { newId } from '../lib/id'
import {
  CURRENCIES,
  HOME_CURRENCY,
  type CurrencyCode,
  formatMoney,
  formatPercent,
  parseAmount,
  toInputString,
} from '../lib/money'

const CUSTOM = '__custom'

interface CustomDraft {
  name: string
  category: ItemCategory
  price: string
  currency: string
  save: boolean
}

interface LineDraft {
  key: string
  itemId: string
  qty: number
  firstTimeDouble: boolean
  custom: CustomDraft
  /** When editing: the original item and its list price at the time, kept unless the item changes. */
  orig?: { itemId: string; unitPrice: number }
}

const emptyCustom = (): CustomDraft => ({ name: '', category: 'bundle', price: '', currency: '', save: true })
const emptyLine = (): LineDraft => ({ key: newId(), itemId: '', qty: 1, firstTimeDouble: false, custom: emptyCustom() })

type FxState =
  | { status: 'home' }
  | { status: 'loading' }
  | { status: 'ok'; rate: number; rateDate: string }
  | { status: 'error'; message: string }

interface Props {
  game: GameConfig
  items: ResolvedItem[]
  purchases: Purchase[]
  existing?: Purchase
  onClose: () => void
}

export function PurchaseForm({ game, items, purchases, existing, onClose }: Props) {
  const settings = useGameSettings(game.id)
  const globalFee = useGlobalSetting('fxFee')
  const primary = game.currencies.find((c) => c.id === game.primaryCurrency)!

  const [date, setDate] = useState(existing?.date ?? todayISO())
  // Channel and currency default to the channel used last time and that channel's usual currency.
  const [channelChoice, setChannelChoice] = useState(existing?.channelId ?? '')
  const [currencyChoice, setCurrencyChoice] = useState<CurrencyCode | null>(existing?.paidCurrency ?? null)
  const channelId = channelChoice || settings.lastChannel || game.channels[0].id
  const currency =
    currencyChoice ?? game.channels.find((c) => c.id === channelId)?.defaultCurrency ?? HOME_CURRENCY
  const [lines, setLines] = useState<LineDraft[]>(
    existing
      ? existing.lines.map((l) => ({
          key: newId(),
          itemId: items.some((i) => i.id === l.itemId) ? l.itemId : CUSTOM,
          qty: l.qty,
          firstTimeDouble: l.firstTimeDouble,
          custom: {
            name: l.name,
            category: l.category,
            price: toInputString(l.unitPrice, HOME_CURRENCY),
            currency: String(grantsValue(game, l.grants) / l.qty),
            save: false,
          },
          orig: { itemId: l.itemId, unitPrice: l.unitPrice },
        }))
      : [emptyLine()],
  )
  const [gift, setGift] = useState(existing?.gift ?? false)
  // null = not typed yet: show the suggested amount instead.
  const [paidTyped, setPaidTyped] = useState<string | null>(
    existing ? toInputString(existing.paidAmount, existing.paidCurrency) : null,
  )
  const [bankInput, setBankInput] = useState(
    existing?.bankAmount != null ? toInputString(existing.bankAmount, HOME_CURRENCY) : '',
  )
  const [patch, setPatch] = useState(existing?.patch ?? recentPatches(purchases)[0] ?? '')
  const [bonusInput, setBonusInput] = useState(
    existing ? String(grantsValue(game, existing.bonusGrants) || '') : '',
  )
  const [note, setNote] = useState(existing?.note ?? '')
  const [manualRate, setManualRate] = useState('')
  const [fx, setFx] = useState<FxState>({ status: 'home' })
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  const firstSelect = useRef<HTMLSelectElement>(null)

  useEffect(() => firstSelect.current?.focus(), [])

  // Exchange rate for the purchase date.
  const fee = existing ? existing.fxFee : globalFee
  useEffect(() => {
    if (currency === HOME_CURRENCY) {
      setFx({ status: 'home' })
      return
    }
    if (existing && existing.paidCurrency === currency && existing.date === date && existing.fxRate != null) {
      setFx({ status: 'ok', rate: existing.fxRate, rateDate: existing.fxDate ?? date })
      return
    }
    let cancelled = false
    setFx({ status: 'loading' })
    getRate(date, currency, HOME_CURRENCY)
      .then((r) => !cancelled && setFx({ status: 'ok', ...r }))
      .catch((e: Error) => !cancelled && setFx({ status: 'error', message: e.message }))
    return () => {
      cancelled = true
    }
  }, [date, currency, existing])

  const doubles = useMemo(
    () => doubleStatus(purchases.filter((p) => p.id !== existing?.id), items, settings.doubleResetDate),
    [purchases, items, settings.doubleResetDate, existing?.id],
  )
  const doubleAvailable = (itemId: string) => doubles.some((d) => d.item.id === itemId && !d.usedOn)

  // Resolve each draft line into a stored line (or null if incomplete).
  const built: (PurchaseLine | null)[] = lines.map((d) => {
    if (d.itemId === CUSTOM) {
      const price = parseAmount(d.custom.price, HOME_CURRENCY)
      const amount = Number(d.custom.currency || 0)
      if (!d.custom.name.trim() || price == null || !Number.isFinite(amount)) return null
      return {
        itemId: existing?.lines.find((l) => l.name === d.custom.name)?.itemId ?? `adhoc-${d.key}`,
        name: d.custom.name.trim(),
        category: d.custom.category,
        qty: d.qty,
        unitPrice: taxedPrice(price, game, settings.salesTaxRate),
        firstTimeDouble: false,
        grants: amount ? { [game.primaryCurrency]: amount * d.qty } : {},
      }
    }
    const item = items.find((i) => i.id === d.itemId)
    if (!item) return null
    const ftd = d.firstTimeDouble && !!item.firstTimeGrants
    const keepPrice = d.orig && d.orig.itemId === item.id
    return {
      itemId: item.id,
      name: item.name,
      category: item.category,
      qty: d.qty,
      unitPrice: keepPrice ? d.orig!.unitPrice : taxedPrice(item.price, game, settings.salesTaxRate),
      firstTimeDouble: ftd,
      grants: lineGrants(item, d.qty, ftd),
    }
  })
  const complete = built.every((l): l is PurchaseLine => l !== null)
  const listTotal = built.reduce((s, l) => s + (l ? l.unitPrice * l.qty : 0), 0)

  // Suggested paid amount: list price on the official home store, otherwise what you paid last time.
  let suggestion: number | null = null
  if (complete && built.length > 0) {
    if (channelId === 'official' && currency === HOME_CURRENCY) suggestion = listTotal
    else if (built.length === 1 && built[0]) {
      const last = settings.lastPaid[`${channelId}:${currency}:${built[0].itemId}`]
      if (last != null) suggestion = last * built[0].qty
    }
  }
  const paidInput = paidTyped ?? (suggestion != null ? toInputString(suggestion, currency) : '')

  const rate = fx.status === 'ok' ? fx.rate : fx.status === 'error' ? Number(manualRate) || null : null
  const paidAmount = gift ? 0 : parseAmount(paidInput, currency)
  const bankAmount = bankInput.trim() ? parseAmount(bankInput, HOME_CURRENCY) : null
  const bonus = Number(bonusInput || 0)

  const draft: Purchase | null =
    complete && paidAmount != null && (currency === HOME_CURRENCY || rate != null || gift)
      ? {
          id: existing?.id ?? newId(),
          gameId: game.id,
          date,
          channelId,
          patch: patch.trim(),
          note: note.trim(),
          gift,
          paidAmount,
          paidCurrency: gift ? HOME_CURRENCY : currency,
          fxRate: currency === HOME_CURRENCY || gift ? null : rate,
          fxDate: fx.status === 'ok' ? fx.rateDate : currency === HOME_CURRENCY ? null : date,
          fxFee: currency === HOME_CURRENCY ? 0 : fee,
          bankAmount: gift ? null : bankAmount,
          bonusGrants: bonus > 0 ? { [game.primaryCurrency]: bonus } : {},
          lines: built as PurchaseLine[],
          // Timestamps are set when saving.
          createdAt: existing?.createdAt ?? '',
          updatedAt: existing?.updatedAt ?? '',
        }
      : null
  const preview = draft ? purchaseAmounts(game, draft) : null

  function updateLine(key: string, patchLine: Partial<LineDraft>) {
    setLines((ls) => ls.map((l) => (l.key === key ? { ...l, ...patchLine } : l)))
  }

  function selectItem(key: string, itemId: string) {
    updateLine(key, { itemId, firstTimeDouble: doubleAvailable(itemId) })
  }

  function changeChannel(id: string) {
    setChannelChoice(id)
    // A new channel brings its usual currency (unless editing an existing purchase).
    if (!existing) setCurrencyChoice(null)
  }

  async function save(e: React.FormEvent) {
    e.preventDefault()
    setError('')
    if (!complete) return setError('Pick an item for every line (custom items need a name and price).')
    if (!gift && paidAmount == null) return setError('Enter the amount paid.')
    if (!draft) return setError('Waiting for the exchange rate. Enter it by hand if it does not load.')
    setSaving(true)
    try {
      // Save new custom items to the item list so they show up in the dropdown next time.
      const finalLines: PurchaseLine[] = []
      for (const [i, line] of draft.lines.entries()) {
        const d = lines[i]
        if (d.itemId === CUSTOM && d.custom.save && line.itemId.startsWith('adhoc-')) {
          const id = `custom-${newId()}`
          const perUnit = Number(d.custom.currency) || 0
          await db.customItems.put({
            id,
            gameId: game.id,
            name: line.name,
            category: line.category,
            price: parseAmount(d.custom.price, HOME_CURRENCY) ?? 0,
            grants: perUnit ? { [game.primaryCurrency]: perUnit } : {},
          })
          finalLines.push({ ...line, itemId: id })
        } else {
          finalLines.push(line)
        }
      }
      const now = new Date().toISOString()
      const toSave = { ...draft, lines: finalLines, createdAt: existing?.createdAt ?? now, updatedAt: now }
      await db.purchases.put(toSave)
      await setGameSetting(game.id, 'lastChannel', channelId)
      if (!gift && finalLines.length === 1 && paidAmount != null) {
        const lastPaid = await getGameSetting(game.id, 'lastPaid')
        const key = `${channelId}:${currency}:${finalLines[0].itemId}`
        await setGameSetting(game.id, 'lastPaid', { ...lastPaid, [key]: Math.round(paidAmount / finalLines[0].qty) })
      }
      onClose()
    } catch (err) {
      setError((err as Error).message)
      setSaving(false)
    }
  }

  async function remove() {
    if (!existing) return
    if (!confirm('Delete this purchase? You can get it back from a restore point in Backups & settings.')) return
    await db.purchases.delete(existing.id)
    onClose()
  }

  const visibleItems = (selected: string) => items.filter((i) => !i.hidden || i.id === selected)

  return (
    <form className="purchase-form" onSubmit={save}>
      <div className="form-head">
        <h2>{existing ? 'Edit purchase' : 'Add purchase'}</h2>
        <button type="button" className="icon" onClick={onClose} aria-label="Close">
          ✕
        </button>
      </div>

      <div className="row">
        <label>
          Date
          <input type="date" value={date} max={todayISO()} onChange={(e) => setDate(e.target.value)} required />
        </label>
        <label>
          Channel
          <select value={channelId} onChange={(e) => changeChannel(e.target.value)}>
            {game.channels.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </label>
        <label className="narrow">
          Paid in
          <select value={currency} onChange={(e) => setCurrencyChoice(e.target.value as CurrencyCode)} disabled={gift}>
            {CURRENCIES.map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
        </label>
      </div>

      <fieldset className="lines">
        <legend>Items</legend>
        {lines.map((l, idx) => {
          const item = items.find((i) => i.id === l.itemId)
          const canDouble = !!item?.firstTimeGrants
          return (
            <div key={l.key} className="line">
              <div className="row">
                <select
                  ref={idx === 0 ? firstSelect : undefined}
                  className="grow"
                  value={l.itemId}
                  onChange={(e) => selectItem(l.key, e.target.value)}
                  aria-label="Item"
                >
                  <option value="">Choose an item…</option>
                  {CATEGORY_ORDER.map((cat) => {
                    const its = visibleItems(l.itemId).filter((i) => i.category === cat)
                    if (!its.length) return null
                    return (
                      <optgroup key={cat} label={CATEGORY_LABELS[cat]}>
                        {its.map((i) => (
                          <option key={i.id} value={i.id}>
                            {i.name} · {formatMoney(i.price)}
                            {i.firstTimeGrants && doubleAvailable(i.id) ? ' · 2× available' : ''}
                          </option>
                        ))}
                      </optgroup>
                    )
                  })}
                  <option value={CUSTOM}>Something else…</option>
                </select>
                <input
                  className="qty"
                  type="number"
                  min={1}
                  value={l.qty}
                  onChange={(e) => updateLine(l.key, { qty: Math.max(1, Number(e.target.value) || 1) })}
                  aria-label="Quantity"
                  title="Quantity"
                />
                {canDouble && (
                  <label className="check" title="First-time purchase bonus (double currency)">
                    <input
                      type="checkbox"
                      checked={l.firstTimeDouble}
                      onChange={(e) => updateLine(l.key, { firstTimeDouble: e.target.checked })}
                    />
                    First-time 2×
                  </label>
                )}
                {lines.length > 1 && (
                  <button
                    type="button"
                    className="icon"
                    onClick={() => setLines((ls) => ls.filter((x) => x.key !== l.key))}
                    aria-label="Remove item"
                  >
                    ✕
                  </button>
                )}
              </div>
              {l.itemId === CUSTOM && (
                <div className="row custom">
                  <input
                    className="grow"
                    placeholder="Name, e.g. Anniversary bundle"
                    value={l.custom.name}
                    onChange={(e) => updateLine(l.key, { custom: { ...l.custom, name: e.target.value } })}
                  />
                  <select
                    value={l.custom.category}
                    onChange={(e) =>
                      updateLine(l.key, { custom: { ...l.custom, category: e.target.value as ItemCategory } })
                    }
                  >
                    {CATEGORY_ORDER.map((c) => (
                      <option key={c} value={c}>
                        {CATEGORY_LABELS[c]}
                      </option>
                    ))}
                  </select>
                  <input
                    className="money"
                    placeholder="List price"
                    inputMode="decimal"
                    value={l.custom.price}
                    onChange={(e) => updateLine(l.key, { custom: { ...l.custom, price: e.target.value } })}
                  />
                  <input
                    className="money"
                    placeholder={primary.name}
                    inputMode="numeric"
                    value={l.custom.currency}
                    onChange={(e) => updateLine(l.key, { custom: { ...l.custom, currency: e.target.value } })}
                    title={`${primary.name} per unit`}
                  />
                  {!existing && (
                    <label className="check">
                      <input
                        type="checkbox"
                        checked={l.custom.save}
                        onChange={(e) => updateLine(l.key, { custom: { ...l.custom, save: e.target.checked } })}
                      />
                      Save to item list
                    </label>
                  )}
                </div>
              )}
            </div>
          )
        })}
        <button type="button" className="link" onClick={() => setLines((ls) => [...ls, emptyLine()])}>
          + Add another item to this order
        </button>
      </fieldset>

      <label className="check">
        <input type="checkbox" checked={gift} onChange={(e) => setGift(e.target.checked)} />
        Gift (someone else paid: the currency counts, the spend doesn't)
      </label>

      {!gift && (
        <div className="row">
          <label>
            Amount paid ({currency})
            <input
              inputMode="decimal"
              value={paidInput}
              placeholder={currency === 'JPY' ? '610' : '0.00'}
              onChange={(e) => setPaidTyped(e.target.value)}
            />
          </label>
          {currency !== HOME_CURRENCY && (
            <label>
              Bank charged ({HOME_CURRENCY}, optional)
              <input
                inputMode="decimal"
                value={bankInput}
                placeholder={preview && preview.source === 'estimate' ? toInputString(preview.spent, HOME_CURRENCY) : ''}
                onChange={(e) => setBankInput(e.target.value)}
              />
            </label>
          )}
        </div>
      )}

      {!gift && currency !== HOME_CURRENCY && (
        <p className="hint">
          {fx.status === 'loading' && 'Getting the exchange rate…'}
          {fx.status === 'ok' &&
            `1 ${currency} = ${fx.rate.toPrecision(5)} ${HOME_CURRENCY} on ${formatDate(fx.rateDate)}` +
              (fee ? ` · plus ${formatPercent(fee, 1)} card fee` : '')}
          {fx.status === 'error' && (
            <>
              Couldn't get the exchange rate ({fx.message}). Enter it by hand: 1 {currency} ={' '}
              <input
                className="money"
                inputMode="decimal"
                value={manualRate}
                onChange={(e) => setManualRate(e.target.value)}
                placeholder="0.0086"
              />{' '}
              {HOME_CURRENCY}
            </>
          )}
        </p>
      )}

      <div className="row">
        <label>
          Patch
          <input value={patch} onChange={(e) => setPatch(e.target.value)} list="patches" placeholder="3.3" />
          <datalist id="patches">
            {recentPatches(purchases).map((p) => (
              <option key={p} value={p} />
            ))}
          </datalist>
        </label>
        <label title="Extra currency on top of the items, e.g. HoYo web-shop bonus">
          Bonus {primary.name}
          <input inputMode="numeric" value={bonusInput} onChange={(e) => setBonusInput(e.target.value)} placeholder="0" />
        </label>
      </div>
      <label>
        Note
        <input value={note} onChange={(e) => setNote(e.target.value)} placeholder="Optional" />
      </label>

      <div className="preview">
        {preview ? (
          <>
            {!gift && (
              <>
                <span>
                  List <b>{formatMoney(preview.list)}</b>
                </span>
                <span>
                  Cost <b>{formatMoney(preview.spent)}</b>
                  {preview.source === 'estimate' && <small> (est.)</small>}
                </span>
                <span className={preview.discount > 0 ? 'good' : preview.discount < 0 ? 'bad' : ''}>
                  Saved <b>{formatMoney(preview.discount)}</b>
                  {preview.list > 0 && ` (${formatPercent(preview.discount / preview.list)})`}
                </span>
              </>
            )}
            <span>
              +<b>{preview.currency.toLocaleString('en-CA')}</b> {primary.name} ({(preview.currency / game.pullCost).toFixed(1)}{' '}
              pulls)
            </span>
          </>
        ) : (
          <span className="muted">Choose an item and enter the amount paid to see the discount.</span>
        )}
      </div>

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
        <button type="submit" className="primary" disabled={saving}>
          {existing ? 'Save changes' : 'Add purchase'}
        </button>
      </div>
    </form>
  )
}
