import { useState } from 'react'
import { type BankConfig, bankTotal, groupPulls, plannedPulls, rowPulls } from '../calc/bank'
import { setGameSetting, useGameSettings } from '../db/settings'
import { currencyBalance } from '../calc/purchase'
import type { Purchase } from '../db/types'
import type { GameConfig } from '../games/types'
import { formatDate, todayISO } from '../lib/dates'

const num = (n: number) => n.toLocaleString('en-CA')

/** Pull bank: what the player holds and how many pulls it makes. Click an amount to change it. */
export function BankView({ game, bank, purchases }: { game: GameConfig; bank: BankConfig; purchases: Purchase[] }) {
  // Currencies that can only be bought: the amount held comes from purchases, not typing.
  const counted = game.currencies.filter((c) => c.purchaseOnly)
  const settings = useGameSettings(game.id)
  const { amounts, updatedAt } = settings.bank
  const ticked = settings.bank.planned ?? {}
  const planned = plannedPulls(bank, ticked)
  const results = bank.groups.map((g) => groupPulls(g, amounts))
  const total = bankTotal(bank, amounts)
  const hasExtra = results.some((r) => r.extraUnits > 0)

  async function save(id: string, value: number) {
    await setGameSetting(game.id, 'bank', { ...settings.bank, amounts: { ...amounts, [id]: value }, updatedAt: todayISO() })
  }

  async function tick(id: string, on: boolean) {
    await setGameSetting(game.id, 'bank', { ...settings.bank, planned: { ...ticked, [id]: on } })
  }

  return (
    <div className="bank">
      <p className="muted small">
        Type in what you have in game (click a number to change it).{' '}
        {updatedAt ? `Last updated ${formatDate(updatedAt)}.` : 'Not filled in yet.'}
      </p>

      <table className="data bank-table">
        <tbody>
          {bank.currencies.map((c) => {
            const amount = amounts[c.id] ?? 0
            const worth = bank.groups
              .map((g) => ({ g, n: rowPulls(g, c.id, amount) }))
              .filter((x) => x.n != null && !x.g.sources.find((s) => s.id === c.id)?.extra)
            const low = c.keepAtLeast != null && amount < c.keepAtLeast
            return (
              <tr key={c.id}>
                <td>{c.name}</td>
                <td className="n">
                  <EditableAmount value={amount} label={c.name} onSave={(v) => save(c.id, v)} />
                </td>
                <td className="muted small">
                  {total != null && bank.total?.row === c.id && `= ${num(total)} ${bank.total.label}`}
                  {worth.map(({ g, n }) => `= ${num(n!)} ${bank.groups.length > 1 ? g.name.split(' (')[0].toLowerCase() : 'pulls'}`).join(', ')}
                  {c.keepAtLeast != null && (
                    <span className={low ? 'warn' : ''}>
                      {c.keepNote ?? `Keep at least ${c.keepAtLeast}`}
                      {low ? ` (${c.keepAtLeast - amount} short)` : ' ✓'}
                    </span>
                  )}
                </td>
              </tr>
            )
          })}
          {counted.map((c) => {
            const held = currencyBalance(purchases, c.id)
            return (
              <tr key={c.id}>
                <td>{c.name}</td>
                <td className={`n ${held < 0 ? 'warn' : ''}`}>
                  <span className="amount">{num(held)}</span>
                </td>
                <td className="muted small">from your purchases minus what you spent</td>
              </tr>
            )
          })}
        </tbody>
      </table>

      <div className="pull-groups">
        {results.map((r) => {
          const next = planned[r.group.id] ?? 0
          const options = (bank.planned ?? []).filter((p) => p.group === r.group.id)
          const nextTerm = next > 0 && (
            <>
              <span className="op">+</span>
              <span className="planned" title="Ticked below: pulls you'll have by the next banner">{num(next)}</span>
            </>
          )
          return (
          <section key={r.group.id} className="pull-group">
            <h3>{r.group.name}</h3>
            {r.extraUnits > 0 ? (
              <>
                <div className="equation">
                  <span className="have" title="From what you hold">{num(r.rawPulls)}</span>
                  {nextTerm}
                  <span className="op">+</span>
                  <span className="could" title="If all the convertible currency went here">{num(r.extraPulls)}</span>
                  <span className="op">=</span>
                  <span className="max" title="Most possible">{num(r.maxPulls + next)}</span>
                  <span className="muted">pulls</span>
                </div>
                <div className="equation small muted">
                  {num(r.rawUnits)} + {num(r.extraUnits)} = {num(r.rawUnits + r.extraUnits)} {r.group.unit}
                </div>
              </>
            ) : (
              <div className="equation">
                <span className="have">{num(r.rawPulls)}</span>
                {next > 0 && (
                  <>
                    {nextTerm}
                    <span className="op">=</span>
                    <span className="max">{num(r.rawPulls + next)}</span>
                  </>
                )}
                <span className="muted">pulls</span>
                <span className="muted small">
                  ({num(r.rawUnits)} {r.group.unit})
                </span>
              </div>
            )}
            {options.length > 0 && (
              <details className="planned-options" open={next > 0 || undefined}>
                <summary>
                  Next banner{next > 0 ? ` (+${num(next)} counted)` : ''}
                </summary>
                {options.map((o) => (
                  <label key={o.id} className="check">
                    <input type="checkbox" checked={!!ticked[o.id]} onChange={(e) => void tick(o.id, e.target.checked)} />
                    <span>
                      {o.label} <span className="muted">(+{o.pulls})</span>
                      {o.hint && <small className="muted"> {o.hint}</small>}
                    </span>
                  </label>
                ))}
                <small className="muted">Pulls you'll have when the next banner comes, but can't hold yet.</small>
              </details>
            )}
          </section>
          )
        })}
      </div>

      {hasExtra && bank.extraNote && (
        <p className="hint bank-note">
          <span className="have">held</span> +{' '}
          {Object.keys(planned).length > 0 && (
            <>
              <span className="planned">next banner</span> +{' '}
            </>
          )}
          <span className="could">{bank.extraLabel ?? 'from converting'}</span> = <span className="max">most possible</span>.{' '}
          {bank.extraNote}
        </p>
      )}
    </div>
  )
}

function EditableAmount({ value, label, onSave }: { value: number; label: string; onSave: (v: number) => void }) {
  const [editing, setEditing] = useState<string | null>(null)
  if (editing == null) {
    return (
      <button className="amount" onClick={() => setEditing(String(value))} title="Click to change">
        {num(value)}
      </button>
    )
  }
  const commit = () => {
    const v = Math.max(0, Math.round(Number(editing.replace(/[,\s]/g, '')) || 0))
    setEditing(null)
    if (v !== value) onSave(v)
  }
  return (
    <input
      className="amount-input"
      inputMode="numeric"
      aria-label={label}
      value={editing}
      autoFocus
      onFocus={(e) => e.target.select()}
      onChange={(e) => setEditing(e.target.value)}
      onBlur={commit}
      onKeyDown={(e) => {
        if (e.key === 'Enter') commit()
        if (e.key === 'Escape') setEditing(null)
      }}
    />
  )
}
