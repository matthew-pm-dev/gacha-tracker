import { useEffect, useRef, useState } from 'react'
import { NavLink, useParams } from 'react-router-dom'
import { getGame } from '../games'
import type { Purchase } from '../db/types'
import { HistoryView } from './HistoryView'
import { usePurchases, useItems } from './hooks'
import { PricesView } from './PricesView'
import { PurchaseForm } from './PurchaseForm'
import { SummaryView } from './SummaryView'

type Tab = 'summary' | 'history' | 'prices'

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

function AvailableGame({ gameId, tab }: { gameId: string; tab: Tab }) {
  const game = getGame(gameId)!
  const purchases = usePurchases(game.id)
  const items = useItems(game)
  const [editing, setEditing] = useState<Purchase | 'new' | null>(null)
  const dialog = useRef<HTMLDialogElement>(null)

  useEffect(() => {
    if (editing) dialog.current?.showModal()
    else dialog.current?.close()
  }, [editing])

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

  if (!purchases) return null
  const base = `/game/${game.id}`

  return (
    <section>
      <header className="page-head">
        <h1>{game.name}</h1>
        <nav className="tabs">
          <NavLink to={base} end>
            Summary
          </NavLink>
          <NavLink to={`${base}/history`}>History</NavLink>
          <NavLink to={`${base}/prices`}>Prices &amp; settings</NavLink>
        </nav>
        <button className="primary" onClick={() => setEditing('new')} title="Shortcut: N">
          + Add purchase
        </button>
      </header>

      {tab === 'summary' && (
        <SummaryView game={game} items={items} purchases={purchases} onAdd={() => setEditing('new')} />
      )}
      {tab === 'history' && <HistoryView game={game} purchases={purchases} onEdit={(p) => setEditing(p)} />}
      {tab === 'prices' && <PricesView game={game} items={items} />}

      <dialog ref={dialog} onClose={() => setEditing(null)} onCancel={() => setEditing(null)}>
        {editing && (
          <PurchaseForm
            key={editing === 'new' ? 'new' : editing.id}
            game={game}
            items={items}
            purchases={purchases}
            existing={editing === 'new' ? undefined : editing}
            onClose={() => setEditing(null)}
          />
        )}
      </dialog>
    </section>
  )
}
