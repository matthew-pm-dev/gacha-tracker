import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { NavLink, useParams } from 'react-router-dom'
import { purchaseAmounts } from '../calc/purchase'
import { db } from '../db/db'
import type { Purchase } from '../db/types'
import { getGame } from '../games'
import { formatMoney } from '../lib/money'
import { BankView } from './BankView'
import { EventsView } from './EventsView'
import { HistoryView } from './HistoryView'
import { usePurchases, useItems } from './hooks'
import { PricesView } from './PricesView'
import { PullHistoryView } from './PullHistoryView'
import { PurchaseForm } from './PurchaseForm'
import { SpendForm } from './SpendForm'
import { SummaryView } from './SummaryView'
import { TabBar } from './TabBar'

// The addresses keep the tabs' old names (Pull savings, Pull tracker, Purchases), so bookmarks still work.
type Tab = 'summary' | 'pulls' | 'pull-history' | 'history' | 'events' | 'prices'

export function GamePage() {
  const { gameId, tab = 'summary' } = useParams()
  const game = getGame(gameId)
  if (!game) return <p>Unknown game.</p>
  if (!game.available) {
    return (
      <section>
        <h1>{game.name}</h1>
        <p className="muted">Coming soon. Spend tracking for this game is planned for a later phase.</p>
      </section>
    )
  }
  return <AvailableGame key={game.id} gameId={game.id} tab={tab as Tab} />
}

/** What the undo bar can undo: the purchase as saved, and how it was before (none = it was new). */
interface LastChange {
  kind: 'added' | 'edited' | 'deleted'
  purchase: Purchase
  previous?: Purchase
}

const TOAST_MS = 12_000

function AvailableGame({ gameId, tab }: { gameId: string; tab: Tab }) {
  const game = getGame(gameId)!
  const purchases = usePurchases(game.id)
  const items = useItems(game)
  // 'spend': something bought in game with a game currency (HI3 B-Chips).
  const [editing, setEditing] = useState<Purchase | 'new' | 'spend' | null>(null)
  const spendCurrency = game.catalog.find((i) => i.paidWith)?.paidWith
  const spendName = game.currencies.find((c) => c.id === spendCurrency)?.name
  const [last, setLast] = useState<LastChange | null>(null)
  const [sharing, setSharing] = useState(false)
  const dialog = useRef<HTMLDialogElement>(null)

  useEffect(() => {
    if (editing) dialog.current?.showModal()
    else dialog.current?.close()
  }, [editing])

  // The undo bar hides itself after a while.
  useEffect(() => {
    if (!last) return
    const t = setTimeout(() => setLast(null), TOAST_MS)
    return () => clearTimeout(t)
  }, [last])

  // Press N anywhere (outside a text field) to add a purchase.
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      const t = e.target as HTMLElement
      if (e.key.toLowerCase() !== 'n' || e.ctrlKey || e.metaKey || e.altKey) return
      if (t.closest('input, select, textarea, dialog')) return
      e.preventDefault()
      setEditing('new')
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  async function undo() {
    if (!last) return
    if (last.kind === 'added') await db.purchases.delete(last.purchase.id)
    else if (last.kind === 'edited' && last.previous) await db.purchases.put(last.previous)
    else if (last.kind === 'deleted') await db.purchases.put(last.purchase)
    setLast(null)
  }

  if (!purchases) return null
  const base = `/game/${game.id}`
  const describe = (p: Purchase) => {
    const names = p.lines.map((l) => (l.qty > 1 ? `${l.qty}× ${l.name}` : l.name)).join(', ')
    if (p.paidWith) return `${names}, ${p.paidAmount.toLocaleString('en-CA')} ${game.currencies.find((c) => c.id === p.paidWith)?.name ?? p.paidWith}s`
    const spent = purchaseAmounts(game, p).spent
    return p.gift ? `${names} (gift)` : `${names}, ${formatMoney(spent)}`
  }

  return (
    <section>
      <header className="page-head">
        <h1>{game.name}</h1>
        <TabBar current={tab} role="navigation">
          <NavLink to={base} end>
            Summary
          </NavLink>
          {game.bank && <NavLink to={`${base}/pulls`}>Pull savings</NavLink>}
          {game.pulls && <NavLink to={`${base}/pull-history`}>Pull tracker</NavLink>}
          <NavLink to={`${base}/history`}>Purchases</NavLink>
          {game.events && <NavLink to={`${base}/events`}>Events</NavLink>}
          <NavLink to={`${base}/prices`}>Prices &amp; settings</NavLink>
        </TabBar>
        <div className="head-actions">
          {tab === 'summary' && purchases.length > 0 && (
            <button onClick={() => setSharing(true)} title="Share a read-only snapshot of this summary">
              Share…
            </button>
          )}
          {spendCurrency && (
            <button onClick={() => setEditing('spend')} title={`Record something bought in game with ${spendName}s`}>
              Spend<span className="wide-only"> {spendName}s</span>
            </button>
          )}
          <button className="primary" onClick={() => setEditing('new')} title="Shortcut: N">
            + Add<span className="wide-only"> purchase</span>
          </button>
        </div>
      </header>
      {game.wip && (
        <p className="hint wip-note">
          Work in progress: only the Monthly Card is set up so far. Use "＋ New item" in the purchase form for anything else.
        </p>
      )}

      {tab === 'summary' && (
        <SummaryView
          game={game}
          items={items}
          purchases={purchases}
          onAdd={() => setEditing('new')}
          onEdit={(p) => setEditing(p)}
          sharing={sharing}
          onShareClose={() => setSharing(false)}
        />
      )}
      {tab === 'pulls' && game.bank && <BankView game={game} bank={game.bank} purchases={purchases} />}
      {tab === 'pull-history' && game.pulls && <PullHistoryView key={game.id} game={game} cfg={game.pulls} />}
      {tab === 'history' && <HistoryView game={game} purchases={purchases} onEdit={(p) => setEditing(p)} />}
      {tab === 'events' && game.events && <EventsView gameId={game.id} cfg={game.events} />}
      {tab === 'prices' && <PricesView game={game} items={items} />}

      <dialog ref={dialog} onClose={() => setEditing(null)} onCancel={() => setEditing(null)}>
        {editing && (editing === 'spend' || (editing !== 'new' && editing.paidWith)) && (
          <SpendForm
            key={editing === 'spend' ? 'spend' : editing.id}
            game={game}
            currencyId={editing === 'spend' ? spendCurrency! : editing.paidWith!}
            items={items}
            purchases={purchases}
            existing={editing === 'spend' ? undefined : editing}
            onClose={() => setEditing(null)}
            onSaved={(purchase, previous) => {
              setLast({ kind: previous ? 'edited' : 'added', purchase, previous })
              setEditing(null)
            }}
            onDeleted={(purchase) => {
              setLast({ kind: 'deleted', purchase })
              setEditing(null)
            }}
          />
        )}
        {editing && editing !== 'spend' && (editing === 'new' || !editing.paidWith) && (
          <PurchaseForm
            key={editing === 'new' ? 'new' : editing.id}
            game={game}
            items={items}
            purchases={purchases}
            existing={editing === 'new' ? undefined : editing}
            onClose={() => setEditing(null)}
            onSaved={(purchase, previous) => {
              setLast({ kind: previous ? 'edited' : 'added', purchase, previous })
              setEditing(null)
            }}
            onDeleted={(purchase) => {
              setLast({ kind: 'deleted', purchase })
              setEditing(null)
            }}
          />
        )}
      </dialog>

      {/* Outside the page, so it always sticks to the window. */}
      {last &&
        createPortal(
          <div className="toast" role="status">
            <span>
              {last.kind === 'added' ? 'Added' : last.kind === 'edited' ? 'Saved changes to' : 'Deleted'}:{' '}
              <b>{describe(last.purchase)}</b>
            </span>
            {last.kind !== 'deleted' && (
              <button
                className="link"
                onClick={() => {
                  const current = purchases.find((p) => p.id === last.purchase.id) ?? last.purchase
                  setLast(null)
                  setEditing(current)
                }}
              >
                Edit
              </button>
            )}
            <button className="link" onClick={undo}>
              Undo
            </button>
            <button className="icon" onClick={() => setLast(null)} aria-label="Dismiss">
              ✕
            </button>
          </div>,
          document.body,
        )}
    </section>
  )
}
