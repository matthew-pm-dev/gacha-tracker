import { useLiveQuery } from 'dexie-react-hooks'
import { createPortal } from 'react-dom'
import { mergeOffers } from '../calc/entries'
import { shownName } from '../calc/names'
import { firstDay } from '../calc/pulls'
import { getGameSetting, getGlobalSetting, setGameSetting, setGlobalSetting } from '../db/settings'
import type { Banner, Pull } from '../db/types'
import type { PullData } from '../games/pulldata'
import type { GameConfig, PullConfig } from '../games/types'
import { formatDate, todayISO } from '../lib/dates'
import { setNotice } from './notices'

/** Asks, on a game's Pull tracker, whether to show a banner that's over as one entry. One banner at a time. */
export function MergeNotice({ game, cfg, data, runs, pulls, onMerge, onPoint }: {
  game: GameConfig
  cfg: PullConfig
  data: PullData
  runs: Banner[]
  pulls: Pull[]
  onMerge: (entries: Banner[]) => void
  /** Pointing at the button (its entries), or not anymore (none). */
  onPoint: (entries: Banner[]) => void
}) {
  // Read here, not with their defaults first: it would flash up for someone who turned it off.
  const saved = useLiveQuery(async () => ({ ask: await getGlobalSetting('askToMerge'), kept: await getGameSetting(game.id, 'pullsKeptApart') }), [game.id])
  const entries = saved?.ask ? mergeOffers(cfg, data, runs, saved.kept, todayISO())[0] : undefined
  if (!saved || !entries) return null

  return createPortal(
    <div className="pass-notice duplicate-notice" role="status">
      <b>Show this banner as one entry?</b>
      <span>{shownName(cfg, entries[0].name)}</span>
      <ul>
        {entries.map((e) => (
          <li key={e.id} className="small">
            <span>
              {e.pulls} pulls <span className="muted">from {formatDate(firstDay(e, pulls))}</span>
            </span>
          </li>
        ))}
      </ul>
      <span className="muted small">You went back and forth between banners, so it's listed in {entries.length} parts. As one entry the list is shorter; pity and results stay the same.</span>
      <div className="actions">
        <button
          className="primary"
          onClick={() => onMerge(entries)}
          onMouseEnter={() => onPoint(entries)}
          onMouseLeave={() => onPoint([])}
          onFocus={() => onPoint(entries)}
          onBlur={() => onPoint([])}
        >
          Show as one entry
        </button>
        <button onClick={() => void setGameSetting(game.id, 'pullsKeptApart', [...saved.kept, entries[0].id])} title="You can change this later, in the list">
          Keep the parts
        </button>
      </div>
      <button
        className="link subtle"
        onClick={() => {
          void setGlobalSetting('askToMerge', false)
          setNotice('You won’t be asked anymore. “Show as one entry” stays in the list, and Backups & settings can turn this back on.')
        }}
      >
        Don't ask anymore
      </button>
    </div>,
    // With the notices every page can have (Layout), so they stack.
    document.querySelector('.corner-notices') ?? document.body,
  )
}
