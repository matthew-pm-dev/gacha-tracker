import { Fragment, useState } from 'react'
import { type BankConfig, groupPulls, plannedAmount, plannedPulls, pullsToCompare, rowPulls } from '../calc/bank'
import { setGameSetting, useGameSettings } from '../db/settings'
import { currencyBalance } from '../calc/purchase'
import type { Purchase } from '../db/types'
import type { GameConfig } from '../games/types'
import { formatDate, todayISO } from '../lib/dates'
import { PityStanding } from './PityStanding'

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
  const hasExtra = results.some((r) => r.extraUnits > 0)

  async function save(id: string, value: number) {
    await setGameSetting(game.id, 'bank', { ...settings.bank, amounts: { ...amounts, [id]: value }, updatedAt: todayISO() })
  }

  const groupName = (id: string) => {
    const g = bank.groups.find((x) => x.id === id)!
    return bank.groups.length > 1 ? g.name.split(' (')[0].toLowerCase() : 'pulls'
  }

  async function tick(id: string, on: boolean | number) {
    await setGameSetting(game.id, 'bank', { ...settings.bank, planned: { ...ticked, [id]: on } })
  }

  return (
    <div className="bank">
      <p className="muted small">
        Type in what you have in game (click a number to change it).{' '}
        {updatedAt ? `Last updated ${formatDate(updatedAt)}.` : 'Not filled in yet.'}
      </p>

      <div className="wide">
        <table className="data bank-table">
          <tbody>
            {bank.currencies.map((c) => {
              const amount = amounts[c.id] ?? 0
              const all = bank.groups.map((g) => ({ g, n: rowPulls(g, c.id, amount) })).filter((x) => x.n != null)
              const isExtra = (x: (typeof all)[number]) => !!x.g.sources.find((s) => s.id === c.id)?.extra
              const worth = all.filter((x) => !isExtra(x))
              // Convertible currency (Origeometry): what it could become in the main kind of pull
              // (the first group, e.g. Headhunting); the boxes below show the rest. HI3's Crystals pay for any kind.
              const could = worth.length ? [] : all.filter(isExtra).slice(0, 1)
              const low = c.keepAtLeast != null && amount < c.keepAtLeast
              const options = (bank.planned ?? []).filter((p) => p.after === c.id)
              return (
                <Fragment key={c.id}>
                <tr>
                  <td>{c.name}</td>
                  <td className="n">
                    <EditableAmount value={amount} label={c.name} onSave={(v) => save(c.id, v)} />
                  </td>
                  <td className="muted small">
                    {!c.hideWorth && worth.map(({ g, n }) => `= ${num(n!)} ${groupName(g.id)}`).join(', ')}
                    {could.length > 0 &&
                      `= ${num(could[0].n!)} ${bank.extraIsMain ? 'pulls' : groupName(could[0].g.id)}`}
                    {c.keepAtLeast != null && (
                      <span className={low ? 'warn' : ''}>
                        {c.keepNote ?? `Keep at least ${c.keepAtLeast}`}
                        {low ? ` (${c.keepAtLeast - amount} short)` : ' ✓'}
                      </span>
                    )}
                  </td>
                </tr>
                {options.map((o) => {
                  const n = plannedAmount(o, ticked)
                  return (
                    <tr key={o.id} className="planned-row">
                      <td colSpan={2}>
                        {o.choices ? (
                          // A choice of how many (always at least the first): no checkbox.
                          <label className="check choice">
                            <span>{o.label}</span>
                            <select className="inline-select" value={n} onChange={(e) => void tick(o.id, Number(e.target.value))}>
                              {o.choices.map((ch) => (
                                <option key={ch.pulls} value={ch.pulls}>
                                  {ch.label}
                                </option>
                              ))}
                            </select>
                          </label>
                        ) : (
                          <label className="check">
                            <input type="checkbox" checked={!!ticked[o.id]} onChange={(e) => void tick(o.id, e.target.checked)} />
                            <span>
                              {o.label}
                              {o.hint && <small className="muted">{o.hint}</small>}
                            </span>
                          </label>
                        )}
                      </td>
                      <td className="muted small">{`= ${num(n || o.pulls)} ${groupName(o.group)}`}</td>
                    </tr>
                  )
                })}
                </Fragment>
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
      </div>

      <div className="pull-groups">
        {results.map((r) => {
          const next = planned[r.group.id] ?? 0
          // Ticked next-banner pulls are as good as held: they become real pulls when it starts.
          const have = (
            <span className="have" title={next > 0 ? `From what you hold, plus ${num(next)} for the next banner` : 'From what you hold'}>
              {num(r.rawPulls + next)}
              {next > 0 && '*'}
            </span>
          )
          const could = (
            <span className="could" title="If all the convertible currency went here">
              {num(r.extraPulls)}
            </span>
          )
          // What the player mainly pulls with goes first.
          const [first, second] = bank.extraIsMain ? [could, have] : [have, could]
          const [firstUnits, secondUnits] = bank.extraIsMain ? [r.extraUnits, r.rawUnits] : [r.rawUnits, r.extraUnits]
          return (
          <section key={r.group.id} className="pull-group">
            <h3>{r.group.name}</h3>
            {r.extraUnits > 0 ? (
              <>
                <div className="equation">
                  {first}
                  <span className="op">+</span>
                  {second}
                  <span className="op">=</span>
                  <span className="max" title="Most possible">{num(r.maxPulls + next)}</span>
                  <span className="muted">pulls</span>
                </div>
                <div className="equation small muted">
                  {num(firstUnits)} + {num(secondUnits)} = {num(r.rawUnits + r.extraUnits)} {r.group.unit}
                </div>
              </>
            ) : (
              <div className="equation">
                {have}
                <span className="muted">pulls</span>
                <span className="muted small">
                  ({num(r.rawUnits)} {r.group.unit})
                </span>
              </div>
            )}
            {next > 0 && (
              <p className="muted small planned-note">
                * includes {num(next)} pulls for the next banner (set above): you'll have them when it starts.
              </p>
            )}
          </section>
          )
        })}
      </div>

      {game.pulls && (
        <PityStanding
          game={game}
          cfg={game.pulls}
          pullsFor={(counts) => pullsToCompare(bank, amounts, ticked, counts)}
        />
      )}

      {hasExtra && bank.extraNote && (
        <p className="hint bank-note">
          {bank.extraIsMain ? (
            <>
              <span className="could">{bank.extraLabel ?? 'from converting'}</span> + <span className="have">cards</span>
            </>
          ) : (
            <>
              <span className="have">held</span> + <span className="could">{bank.extraLabel ?? 'from converting'}</span>
            </>
          )}{' '}
          = <span className="max">most possible</span>.{' '}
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
