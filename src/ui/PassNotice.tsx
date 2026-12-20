import { useLiveQuery } from 'dexie-react-hooks'
import { Link } from 'react-router-dom'
import { passNoticeDue, subscriptionStatus } from '../calc/summary'
import { db } from '../db/db'
import { getGameSetting, setGameSetting } from '../db/settings'
import { GAMES } from '../games'
import { formatDate } from '../lib/dates'
import { useToday } from './hooks'

/**
 * Tells the user, on any page, that a monthly pass ran out: one notice for all games. It stays
 * until closed (or the pass is renewed) and then doesn't come back for the same expiry.
 */
export function PassNotice() {
  const today = useToday()
  const expired = useLiveQuery(async () => {
    const [purchases, custom] = await Promise.all([db.purchases.toArray(), db.customItems.toArray()])
    const all = await Promise.all(
      GAMES.map(async (game) => {
        const items = [...game.catalog, ...custom.filter((i) => i.gameId === game.id)]
        const status = subscriptionStatus(purchases.filter((p) => p.gameId === game.id), items, today)
        const due = passNoticeDue(status, await getGameSetting(game.id, 'passNoticeSeen'), today)
        const name = items.find((i) => i.category === 'subscription' && i.durationDays)?.name ?? 'Monthly pass'
        return due ? [{ game, name, expiresOn: status.expiresOn! }] : []
      }),
    )
    return all.flat()
  }, [today])
  if (!expired?.length) return null

  return (
    <div className="pass-notice" role="status">
      <b>{expired.length > 1 ? 'Monthly passes ran out' : 'Monthly pass ran out'}</b>
      <ul>
        {expired.map(({ game, name, expiresOn }) => (
          <li key={game.id}>
            <Link to={`/game/${game.id}`}>{game.name}</Link>
            <span className="muted small">
              {name} · {expiresOn === today ? 'today' : formatDate(expiresOn)}
            </span>
          </li>
        ))}
      </ul>
      <button onClick={() => expired.forEach((e) => void setGameSetting(e.game.id, 'passNoticeSeen', e.expiresOn))}>Got it</button>
    </div>
  )
}
