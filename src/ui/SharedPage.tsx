import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { decodeShare, isOverview, type SharedData, type SharedSummary } from '../calc/share'
import { GAMES, getGame } from '../games'
import { formatDate } from '../lib/dates'
import { LegalNotice } from './LegalNotice'
import { OverviewSnapshot } from './OverviewSnapshot'
import { ReportKpis, ReportTables } from './SummaryReport'

/**
 * A shared snapshot, read from the link only. It never opens this browser's own data,
 * so it shows the same thing to anyone, app user or not.
 */
export function SharedPage() {
  const { code = '' } = useParams()
  const [data, setData] = useState<SharedData | null>(null)
  const [error, setError] = useState(false)
  useEffect(() => {
    decodeShare(code).then(setData, () => setError(true))
  }, [code])
  const game = data && !isOverview(data) ? getGame(data.game) : undefined

  return (
    <div className="shared-page">
      {error || (data && !isOverview(data) && !game) ? (
        <p className="error">This snapshot link is incomplete or damaged. Ask for the link again (copy all of it).</p>
      ) : data && isOverview(data) ? (
        <OverviewSnapshot data={data} />
      ) : data && game ? (
        <SharedSnapshot game={game} data={data as SharedSummary} />
      ) : (
        <p className="muted">Loading…</p>
      )}
      <p className="shared-foot muted small">
        Made with Gacha Tracker · <Link to="/">Open the app</Link>
      </p>
      <LegalNotice games={game ? [game] : GAMES} />
    </div>
  )
}

export function SharedSnapshot({ game, data }: { game: NonNullable<ReturnType<typeof getGame>>; data: SharedSummary }) {
  return (
    <div className="summary shared">
      <header className="shared-head">
        <h1>{game.name} spending</h1>
        <span className="muted">Snapshot from {formatDate(data.taken)} · read-only</span>
      </header>
      <ReportKpis game={game} data={data} />
      <ReportTables game={game} data={data} />
    </div>
  )
}
