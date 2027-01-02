import { useEffect, useMemo, useRef, useState } from 'react'
import { OTHER, channelList, findChannelByName } from '../calc/channels'
import { eachTimeName, eachTimePart, findSimilarItems, officialPrice, type ResolvedItem } from '../calc/items'
import { addGrants, grantsValue, lineGrants, purchaseAmounts, taxedPrice } from '../calc/purchase'
import { patchOn } from '../calc/patches'
import { doubleStatus, recentPatches } from '../calc/summary'
import { VERSIONS } from '../games/versions'
import { db } from '../db/db'
import { getGameSetting, getGlobalSetting, setGameSetting, setGlobalSetting, useGameSettings, useGlobalSetting } from '../db/settings'
import type { Purchase, PurchaseLine } from '../db/types'
import { CATEGORY_LABELS, CATEGORY_ORDER, type CatalogItem, type GameConfig, type Grants, type ItemCategory } from '../games/types'
import { formatDate, todayISO } from '../lib/dates'
import { getRate } from '../lib/fx'
import { newId } from '../lib/id'
import { SimilarItemsWarning, confirmDuplicate } from './SimilarItems'
import {
  convert,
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
  amount: string
  currencyId: string
  save: boolean
}

interface LineDraft {
  key: string
  itemId: string
  qty: number
  firstTimeDouble: boolean
  /** Missed bonuses for items with a missable bonus (HI3 Monthly Card). */
  missed: number
  custom: CustomDraft
  /** This time's name, for items sold under a new name each time (CatalogItem.nameEachTime). */
  label: string
  /** When editing: the original item and its list price at the time, kept unless the item changes. */
  /** The stored line when editing: its item, price, and the currency it gave (may be several). */
  orig?: { itemId: string; unitPrice: number; grants: Grants; qty: number; amount: string; currencyId: string }
}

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
  /** Called after saving, with the purchase as it was before (when editing) so the change can be undone. */
  onSaved: (saved: Purchase, previous?: Purchase) => void
  onDeleted: (deleted: Purchase) => void
}

export function PurchaseForm({ game, items, purchases, existing, onClose, onSaved, onDeleted }: Props) {
  const settings = useGameSettings(game.id)
  const globalFee = useGlobalSetting('fxFee')
  const primary = game.currencies.find((c) => c.id === game.primaryCurrency)!

  const emptyCustom = (): CustomDraft => ({
    name: '',
    category: 'bundle',
    price: '',
    amount: '',
    currencyId: game.primaryCurrency,
    save: true,
  })
  const emptyLine = (): LineDraft => ({ key: newId(), itemId: '', qty: 1, firstTimeDouble: false, missed: 0, custom: emptyCustom(), label: '' })

  // ---- State ----
  const [date, setDate] = useState(existing?.date ?? todayISO())
  const [editingDate, setEditingDate] = useState(false)
  // Channel defaults to the one used last time; currency to that channel's default (user-settable).
  const [channelChoice, setChannelChoice] = useState(existing?.channelId ?? '')
  const [currencyChoice, setCurrencyChoice] = useState<CurrencyCode | null>(existing?.paidCurrency ?? null)
  const customChannels = useGlobalSetting('customChannels')
  const channels = channelList(game, customChannels, existing?.channelId)
  const lastChannel = channels.some((c) => c.id === settings.lastChannel) ? settings.lastChannel : null
  const channelId = channelChoice || lastChannel || channels[0].id
  const channel = channels.find((c) => c.id === channelId)
  // "Other": where it was bought, optionally saved as a new channel for next time.
  const [otherSource, setOtherSource] = useState(existing?.otherSource ?? '')
  const [saveSource, setSaveSource] = useState(true)
  const sourceMatch = channelId === OTHER ? findChannelByName(channels, otherSource) : undefined
  const channelDefaultCurrency = settings.channelCurrency[channelId] ?? channel?.defaultCurrency ?? HOME_CURRENCY
  const currency = currencyChoice ?? channelDefaultCurrency

  const [lines, setLines] = useState<LineDraft[]>(() =>
    existing
      ? existing.lines.map((l) => {
          const [currencyId, amount] = Object.entries(l.grants)[0] ?? [game.primaryCurrency, 0]
          // Stored prices include sales tax; the form's custom price is before tax (taxedPrice adds it).
          const preTax = game.addsSalesTax ? Math.round(l.unitPrice / (1 + settings.salesTaxRate)) : l.unitPrice
          return {
            key: newId(),
            itemId: items.some((i) => i.id === l.itemId) ? l.itemId : CUSTOM,
            qty: l.qty,
            firstTimeDouble: l.firstTimeDouble,
            missed: l.missed ?? 0,
            custom: {
              name: l.name,
              category: l.category,
              price: toInputString(preTax, HOME_CURRENCY),
              amount: String(amount / l.qty),
              currencyId,
              save: false,
            },
            label: (() => {
              const it = items.find((i) => i.id === l.itemId)
              return it?.nameEachTime ? eachTimePart(it, l.name) : ''
            })(),
            orig: { itemId: l.itemId, unitPrice: l.unitPrice, grants: l.grants, qty: l.qty, amount: String(amount / l.qty), currencyId },
          }
        })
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
  // Patch: the version live on the purchase date (follows the date) unless typed over.
  const [patchTyped, setPatchTyped] = useState<string | null>(existing ? existing.patch : null)
  const patch = patchTyped ?? patchOn(VERSIONS[game.id], date) ?? recentPatches(purchases)[0] ?? ''
  const existingBonus = existing ? grantsValue(game, existing.bonusGrants) : 0
  const [showBonus, setShowBonus] = useState(existingBonus > 0)
  const [bonusInput, setBonusInput] = useState(existingBonus ? String(existingBonus) : '')
  const [bonusPct, setBonusPct] = useState('')
  const [note, setNote] = useState(existing?.note ?? '')
  const [manualRate, setManualRate] = useState('')
  const [fx, setFx] = useState<FxState>({ status: 'home' })
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  const firstSelect = useRef<HTMLSelectElement>(null)

  useEffect(() => firstSelect.current?.focus(), [])

  // ---- Exchange rate for the purchase date ----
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

  // ---- Exchange rate for games priced in another currency (list price in CAD) ----
  const listCurrency = game.listCurrency && game.listCurrency !== HOME_CURRENCY ? game.listCurrency : null
  const [listRate, setListRate] = useState<number | null>(null)
  useEffect(() => {
    if (!listCurrency) return
    let cancelled = false
    getRate(date, listCurrency, HOME_CURRENCY)
      .then((r) => !cancelled && setListRate(r.rate))
      .catch(() => !cancelled && setListRate(null))
    return () => {
      cancelled = true
    }
  }, [date, listCurrency])
  /** An item's official price in CAD (tax added where the store adds it). */
  const homeListPrice = (item: CatalogItem) => {
    const foreign = listCurrency ? item.otherPrices?.[listCurrency] : undefined
    if (foreign != null && listRate != null) return convert(foreign, listCurrency!, HOME_CURRENCY, listRate)
    return taxedPrice(item.price, game, settings.salesTaxRate)
  }

  const doubles = useMemo(
    () => doubleStatus(purchases.filter((p) => p.id !== existing?.id), items, settings.doubleResetDate, settings.doubleOverrides),
    [purchases, items, settings.doubleResetDate, settings.doubleOverrides, existing?.id],
  )
  const doubleAvailable = (itemId: string) => doubles.some((d) => d.item.id === itemId && !d.usedOn)

  // ---- Build stored lines from the drafts (null = incomplete) ----
  const built: (PurchaseLine | null)[] = lines.map((d) => {
    if (d.itemId === CUSTOM) {
      const price = parseAmount(d.custom.price, HOME_CURRENCY)
      const amount = Number(d.custom.amount || 0)
      if (!d.custom.name.trim() || price == null || !Number.isFinite(amount)) return null
      // Editing a line whose item isn't listed (one-off, or removed from the list): keep its id so
      // it still groups with the same item, and keep everything it gave if the amount wasn't changed.
      const o = d.orig && !items.some((i) => i.id === d.orig!.itemId) ? d.orig : undefined
      const sameGives = o && d.custom.amount === o.amount && d.custom.currencyId === o.currencyId
      return {
        itemId: o ? o.itemId : `adhoc-${d.key}`,
        name: d.custom.name.trim(),
        category: d.custom.category,
        qty: d.qty,
        unitPrice: taxedPrice(price, game, settings.salesTaxRate),
        firstTimeDouble: false,
        grants: sameGives
          ? addGrants({}, Object.fromEntries(Object.entries(o.grants).map(([k, n]) => [k, n / o.qty])), d.qty)
          : amount
            ? { [d.custom.currencyId]: amount * d.qty }
            : {},
      }
    }
    const item = items.find((i) => i.id === d.itemId)
    if (!item) return null
    const ftd = d.firstTimeDouble && !!item.firstTimeGrants
    const keepPrice = d.orig && d.orig.itemId === item.id
    const missed = item.missableBonus ? Math.min(d.missed, item.missableBonus.perUnit * d.qty) : 0
    return {
      itemId: item.id,
      name: item.nameEachTime ? eachTimeName(item, d.label) : item.name,
      category: item.category,
      qty: d.qty,
      unitPrice: keepPrice ? d.orig!.unitPrice : homeListPrice(item),
      firstTimeDouble: ftd,
      ...(missed ? { missed } : {}),
      grants: lineGrants(item, d.qty, ftd, missed),
    }
  })
  const complete = built.length > 0 && built.every((l): l is PurchaseLine => l !== null)

  // ---- Suggested amount paid ----
  // Official channels: the official price in the chosen currency. Otherwise (or if unknown), what
  // was paid last time for this exact item, channel and currency.
  let suggestion: number | null = null
  let lastPaidHint: number | null = null
  if (complete) {
    if (channel?.official) {
      let sum = 0
      for (const [i, d] of lines.entries()) {
        const item = items.find((x) => x.id === d.itemId)
        const p = item ? officialPrice(item, currency) : undefined
        if (p == null) {
          sum = NaN
          break
        }
        sum += (currency === HOME_CURRENCY ? built[i]!.unitPrice : p) * built[i]!.qty
      }
      if (!Number.isNaN(sum)) suggestion = sum
    }
    if (built.length === 1) {
      const last = settings.lastPaid[`${channelId}:${currency}:${built[0]!.itemId}`]
      if (last != null) {
        lastPaidHint = last * built[0]!.qty
        if (suggestion == null && channel?.official) suggestion = lastPaidHint
      }
    }
  }
  const paidInput = paidTyped ?? (suggestion != null ? toInputString(suggestion, currency) : '')

  // ---- Bonus currency ----
  const promoBase = lines.reduce((s, d) => {
    const item = items.find((x) => x.id === d.itemId)
    return s + (item?.promoBase ?? 0) * d.qty
  }, 0)
  function setPct(v: string) {
    setBonusPct(v)
    const pct = Number(v)
    setBonusInput(pct > 0 && promoBase > 0 ? String(Math.floor((promoBase * pct) / 100)) : '')
  }

  // ---- Draft purchase for the live preview ----
  const rate = fx.status === 'ok' ? fx.rate : fx.status === 'error' ? Number(manualRate) || null : null
  const paidAmount = gift ? 0 : parseAmount(paidInput, currency)
  const bankAmount = bankInput.trim() ? parseAmount(bankInput, HOME_CURRENCY) : null
  const bonus = Number(bonusInput || 0)

  const draft: Purchase | null =
    complete && paidAmount != null && (gift || currency === HOME_CURRENCY || rate != null)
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
          fxRate: gift || currency === HOME_CURRENCY ? null : rate,
          fxDate: gift || currency === HOME_CURRENCY ? null : fx.status === 'ok' ? fx.rateDate : date,
          fxFee: gift || currency === HOME_CURRENCY ? 0 : fee,
          bankAmount: gift ? null : bankAmount,
          bonusGrants: bonus > 0 ? { [game.primaryCurrency]: bonus } : {},
          lines: built as PurchaseLine[],
          // Timestamps are set when saving.
          createdAt: existing?.createdAt ?? '',
          updatedAt: existing?.updatedAt ?? '',
        }
      : null
  const preview = draft ? purchaseAmounts(game, draft) : null

  // ---- Handlers ----
  function updateLine(key: string, patchLine: Partial<LineDraft>) {
    setLines((ls) => ls.map((l) => (l.key === key ? { ...l, ...patchLine } : l)))
  }
  function updateCustom(key: string, patchCustom: Partial<CustomDraft>) {
    setLines((ls) => ls.map((l) => (l.key === key ? { ...l, custom: { ...l.custom, ...patchCustom } } : l)))
  }
  /** The name used last time for an item sold under a new name each time. */
  function lastNameFor(itemId: string): string | undefined {
    let best: { date: string; name: string } | undefined
    const item = items.find((i) => i.id === itemId)
    for (const p of purchases)
      for (const line of p.lines)
        if (line.itemId === itemId && line.name !== item?.name && (!best || p.date > best.date)) best = { date: p.date, name: line.name }
    return best && item ? eachTimePart(item, best.name) : best?.name
  }
  function selectItem(key: string, itemId: string) {
    updateLine(key, { itemId, firstTimeDouble: doubleAvailable(itemId) })
  }
  function changeChannel(id: string) {
    setChannelChoice(id)
    // A new channel brings its default currency (unless editing an existing purchase).
    if (!existing) setCurrencyChoice(null)
    setPaidTyped(null)
  }
  async function makeCurrencyDefault() {
    await setGameSetting(game.id, 'channelCurrency', { ...settings.channelCurrency, [channelId]: currency })
  }

  async function save(e: React.FormEvent) {
    e.preventDefault()
    setError('')
    if (!complete) return setError('Pick an item for every line (new items need a name and a price).')
    if (!gift && paidAmount == null) return setError('Enter the amount paid.')
    if (!draft) return setError('Waiting for the exchange rate. Enter it by hand if it does not load.')
    if (channelId === OTHER && !otherSource.trim()) return setError('Enter where you bought it.')
    if (listCurrency && listRate == null) return setError(`Waiting for the ${listCurrency} exchange rate for the list price.`)
    for (const d of lines) if (d.itemId === CUSTOM && d.custom.save && !confirmDuplicate(similarTo(d))) return
    setSaving(true)
    try {
      // Save new items to the item list so they show up in the dropdown next time.
      const finalLines: PurchaseLine[] = []
      for (const [i, line] of draft.lines.entries()) {
        const d = lines[i]
        const unlisted = !line.itemId.startsWith('adhoc-') && !items.some((it) => it.id === line.itemId)
        if (d.itemId === CUSTOM && d.custom.save && (line.itemId.startsWith('adhoc-') || unlisted)) {
          // An item no longer in the list keeps its id, so its old purchases group with it again.
          const id = unlisted ? line.itemId : `custom-${newId()}`
          await db.customItems.put({
            id,
            gameId: game.id,
            name: line.name,
            category: line.category,
            price: parseAmount(d.custom.price, HOME_CURRENCY) ?? 0,
            grants: Object.fromEntries(Object.entries(line.grants).map(([k, n]) => [k, n / line.qty])),
          })
          finalLines.push({ ...line, itemId: id })
        } else {
          finalLines.push(line)
        }
      }
      // "Other": use a matching saved channel, save it as a new one, or keep the typed source.
      let finalChannel = channelId
      let source: string | undefined
      if (channelId === OTHER) {
        const name = otherSource.trim()
        if (sourceMatch) finalChannel = sourceMatch.id
        else if (saveSource) {
          finalChannel = `ch-${newId()}`
          const saved = await getGlobalSetting('customChannels')
          await setGlobalSetting('customChannels', [...saved, { id: finalChannel, name, defaultCurrency: currency }])
        } else source = name
      }
      const now = new Date().toISOString()
      const saved: Purchase = {
        ...draft,
        channelId: finalChannel,
        otherSource: source,
        lines: finalLines,
        createdAt: existing?.createdAt ?? now,
        updatedAt: now,
      }
      if (!source) delete saved.otherSource
      await db.purchases.put(saved)
      await setGameSetting(game.id, 'lastChannel', finalChannel)
      if (!gift && finalLines.length === 1 && paidAmount != null) {
        const lastPaid = await getGameSetting(game.id, 'lastPaid')
        const key = `${finalChannel}:${currency}:${finalLines[0].itemId}`
        await setGameSetting(game.id, 'lastPaid', { ...lastPaid, [key]: Math.round(paidAmount / finalLines[0].qty) })
      }
      onSaved(saved, existing)
    } catch (err) {
      setError((err as Error).message)
      setSaving(false)
    }
  }

  async function remove() {
    if (!existing) return
    await db.purchases.delete(existing.id)
    onDeleted(existing)
  }

  /** Existing items that look like a new item being typed in. */
  const similarTo = (d: LineDraft) =>
    d.itemId === CUSTOM && !d.orig
      ? findSimilarItems(items, {
          name: d.custom.name,
          price: parseAmount(d.custom.price, HOME_CURRENCY),
          grants: { [d.custom.currencyId]: Number(d.custom.amount) || 0 },
        })
      : []

  // Items bought with a game currency (HI3 B-Chips) have their own form.
  const visibleItems = (selected: string) => items.filter((i) => !i.paidWith && (!i.hidden || i.id === selected))
  /** Dropdown label price: the official price in the paid currency when known, else CAD. */
  const itemLabelPrice = (i: ResolvedItem) => {
    const p = channel?.official ? officialPrice(i, currency) : undefined
    return p != null && currency !== HOME_CURRENCY ? formatMoney(p, currency) : formatMoney(homeListPrice(i))
  }
  const isToday = date === todayISO()

  return (
    <form className="purchase-form" onSubmit={save}>
      <div className="form-head">
        <div>
          <h2>{existing ? 'Edit purchase' : 'Add purchase'}</h2>
          {editingDate ? (
            <input
              type="date"
              className="date-input"
              value={date}
              max={todayISO()}
              onChange={(e) => e.target.value && setDate(e.target.value)}
              aria-label="Purchase date"
              autoFocus
            />
          ) : (
            <button type="button" className="link subtle" onClick={() => setEditingDate(true)}>
              {isToday ? 'Today' : formatDate(date)} · change date
            </button>
          )}
        </div>
        <button type="button" className="icon" onClick={onClose} aria-label="Close">
          ✕
        </button>
      </div>

      <div className="row">
        <label>
          Bought through
          <select value={channelId} onChange={(e) => changeChannel(e.target.value)}>
            {channels.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </label>
        <label className="narrow" title="The currency you paid in. Pick another one if you used a VPN to buy in another region.">
          Paid in
          <select
            value={currency}
            onChange={(e) => {
              setCurrencyChoice(e.target.value as CurrencyCode)
              setPaidTyped(null)
            }}
            disabled={gift}
          >
            {CURRENCIES.map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
        </label>
      </div>
      {channelId === OTHER && (
        <div className="other-source">
          <div className="row">
            <label className="grow">
              Where did you buy it?
              <input
                value={otherSource}
                onChange={(e) => setOtherSource(e.target.value)}
                placeholder="e.g. Codashop"
                autoFocus={!existing}
              />
            </label>
            {!sourceMatch && (
              <label className="check">
                <input type="checkbox" checked={saveSource} onChange={(e) => setSaveSource(e.target.checked)} />
                Add to the list for next time
              </label>
            )}
          </div>
          {sourceMatch && (
            <p className="hint">
              {sourceMatch.name} is already in the list.{' '}
              <button type="button" className="link" onClick={() => changeChannel(sourceMatch.id)}>
                Use it
              </button>{' '}
              (saving also files it there).
            </p>
          )}
        </div>
      )}
      {!gift && currency !== channelDefaultCurrency && (
        <p className="hint">
          <button type="button" className="link" onClick={makeCurrencyDefault}>
            Always use {currency} for {channel?.name}
          </button>
        </p>
      )}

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
                            {i.name} · {itemLabelPrice(i)}
                            {i.firstTimeGrants && doubleAvailable(i.id)
                              ? ` · first buy gives ${Object.values(i.firstTimeGrants).reduce((a, b) => a + b, 0).toLocaleString('en-CA')}`
                              : ''}
                          </option>
                        ))}
                      </optgroup>
                    )
                  })}
                  <option value={CUSTOM}>＋ New item (not in the list)…</option>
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
                    First-time 2× bonus
                  </label>
                )}
                {item?.missableBonus && (
                  <label
                    className="check"
                    title={`Each one missed takes ${item.missableBonus.amount.toLocaleString('en-CA')} off what it gave`}
                  >
                    {item.missableBonus.label}
                    <input
                      className="qty"
                      type="number"
                      min={0}
                      max={item.missableBonus.perUnit * l.qty}
                      value={l.missed}
                      onChange={(e) =>
                        updateLine(l.key, {
                          missed: Math.max(0, Math.min(item.missableBonus!.perUnit * l.qty, Number(e.target.value) || 0)),
                        })
                      }
                    />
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
              {items.find((i) => i.id === l.itemId)?.nameEachTime && (
                <label className="each-name">
                  {items.find((i) => i.id === l.itemId)!.nameEachTime}
                  <span className="with-suffix">
                    <input
                      value={l.label}
                      onChange={(e) => updateLine(l.key, { label: e.target.value })}
                      placeholder={lastNameFor(l.itemId) ? `last time: ${lastNameFor(l.itemId)}` : 'e.g. Wild Roamer'}
                    />
                    {items.find((i) => i.id === l.itemId)!.nameSuffix && (
                      <span className="muted">{items.find((i) => i.id === l.itemId)!.nameSuffix!.trim()}</span>
                    )}
                  </span>
                </label>
              )}
              {l.itemId === CUSTOM && (
                <div className="custom-item">
                  <div className="row">
                    <label className="grow">
                      Name
                      <input
                        placeholder="e.g. Anniversary bundle"
                        value={l.custom.name}
                        onChange={(e) => updateCustom(l.key, { name: e.target.value })}
                        autoFocus
                      />
                    </label>
                    <label className="narrow">
                      Type
                      <select
                        value={l.custom.category}
                        onChange={(e) => updateCustom(l.key, { category: e.target.value as ItemCategory })}
                      >
                        {CATEGORY_ORDER.map((c) => (
                          <option key={c} value={c}>
                            {CATEGORY_LABELS[c]}
                          </option>
                        ))}
                      </select>
                    </label>
                  </div>
                  <div className="row">
                    <label>
                      Official price ({HOME_CURRENCY})
                      <input
                        inputMode="decimal"
                        placeholder="19.99"
                        value={l.custom.price}
                        onChange={(e) => updateCustom(l.key, { price: e.target.value })}
                      />
                    </label>
                    <label>
                      Gives
                      <span className="input-pair">
                        <input
                          inputMode="numeric"
                          placeholder="1600"
                          value={l.custom.amount}
                          onChange={(e) => updateCustom(l.key, { amount: e.target.value })}
                        />
                        <select
                          value={l.custom.currencyId}
                          onChange={(e) => updateCustom(l.key, { currencyId: e.target.value })}
                          aria-label="Currency it gives"
                        >
                          {game.currencies.map((c) => (
                            <option key={c.id} value={c.id}>
                              {c.name}
                            </option>
                          ))}
                        </select>
                      </span>
                    </label>
                  </div>
                  <SimilarItemsWarning matches={similarTo(l)} onUse={(m) => selectItem(l.key, m.id)} />
                  {!existing && (
                    <label className="check">
                      <input
                        type="checkbox"
                        checked={l.custom.save}
                        onChange={(e) => updateCustom(l.key, { save: e.target.checked })}
                      />
                      Save to the item list for next time
                    </label>
                  )}
                </div>
              )}
            </div>
          )
        })}
        <button type="button" className="link" onClick={() => setLines((ls) => [...ls, emptyLine()])}>
          <span className="text-sign">+</span> Add another item to this order
        </button>
      </fieldset>

      {!gift && (
        <div className="row">
          <label>
            Amount paid ({currency})
            <input
              inputMode="decimal"
              value={paidInput}
              placeholder={
                lastPaidHint != null
                  ? `last time ${toInputString(lastPaidHint, currency)}`
                  : currency === 'JPY'
                    ? '610'
                    : '0.00'
              }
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
        <label className="narrow">
          Patch
          <input value={patch} onChange={(e) => setPatchTyped(e.target.value)} list="patches" placeholder="e.g. 2.1" />
          <datalist id="patches">
            {recentPatches(purchases).map((p) => (
              <option key={p} value={p} />
            ))}
          </datalist>
        </label>
        <label className="grow">
          Note
          <input value={note} onChange={(e) => setNote(e.target.value)} placeholder="Optional" />
        </label>
      </div>

      {showBonus ? (
        <div className="bonus">
          <label>
            Bonus {primary.name}
            <input
              inputMode="numeric"
              value={bonusInput}
              onChange={(e) => {
                setBonusInput(e.target.value)
                setBonusPct('')
              }}
              placeholder="0"
              autoFocus={!existing}
            />
          </label>
          {promoBase > 0 && (
            <label title={`Store promos like "+8% bonus" apply to the base amount (${promoBase.toLocaleString('en-CA')})`}>
              or % of {promoBase.toLocaleString('en-CA')}
              <input
                className="pct"
                inputMode="decimal"
                value={bonusPct}
                onChange={(e) => setPct(e.target.value)}
                placeholder="8"
              />
            </label>
          )}
          <button
            type="button"
            className="icon"
            onClick={() => {
              setShowBonus(false)
              setBonusInput('')
              setBonusPct('')
            }}
            aria-label="Remove bonus"
          >
            ✕
          </button>
        </div>
      ) : (
        <button type="button" className="link left" onClick={() => setShowBonus(true)}>
          <span className="text-sign">+</span> Bonus {primary.name} (store promo)
        </button>
      )}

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
              +<b>{preview.currency.toLocaleString('en-CA')}</b> {primary.name} (
              {(preview.currency / game.pullCost).toFixed(1)} pulls)
            </span>
          </>
        ) : (
          <span className="muted">Choose an item and enter the amount paid to see the discount.</span>
        )}
      </div>

      {error && <p className="error">{error}</p>}

      <div className="actions">
        <label className="check small-check">
          <input type="checkbox" checked={gift} onChange={(e) => setGift(e.target.checked)} />
          Gift
        </label>
        <button type="button" className="help" popoverTarget="gift-help" aria-label="What is a gift?">
          ?
        </button>
        <div id="gift-help" popover="auto" className="popover">
          <b>Gifted purchases</b>
          <p>
            Tick this when someone else bought it for you, for example a friend topping up your account by UID. The
            currency counts toward your totals, but the cost doesn't count as your spending.
          </p>
        </div>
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
