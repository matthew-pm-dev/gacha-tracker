import { useLiveQuery } from 'dexie-react-hooks'
import { useState } from 'react'
import { findDuplicates, keepSeparate, mergeDuplicate, type CustomEvent, type Duplicate } from '../calc/customevents'
import type { EventMark, ShownEvent } from '../calc/events'
import { db } from '../db/db'
import { getGameSetting, setGameSetting, updateCustomEvents } from '../db/settings'
import { GAMES } from '../games'
import type { GameConfig, GameId } from '../games/types'
import { VERSIONS } from '../games/versions'
import { useNow } from './hooks'
import { UndoBar } from './UndoBar'

const day = (e: ShownEvent) => (e.end ? `ends ${new Date(e.end).toLocaleDateString('en-CA', { month: 'short', day: 'numeric' })}` : 'end not known')

/** Asks, on any page, about an entry of the user's that the saved list now seems to have too. One at a time. */
export function DuplicateNotice() {
  const now = useNow()
  const [merged, setMerged] = useState<{ gameId: GameId; before: CustomEvent; name: string; marks: EventMark[] | null } | null>(null)
  const saved = useLiveQuery(
    () => Promise.all(GAMES.map(async (game) => ({ game, customs: await getGameSetting(game.id, 'customEvents'), marks: await getGameSetting(game.id, 'eventMarks') }))),
    [],
  )
  const found = saved?.flatMap(({ game, customs, marks }) =>
    game.events && customs.length ? findDuplicates({ cfg: game.events, versions: VERSIONS[game.id] }, customs, marks, now).map((dup) => ({ game, dup })) : [],
  )[0]

  // Gone once it's unmerged some other way, so it never covers another undo bar.
  const stillMerged = !!merged && !!saved?.find((s) => s.game.id === merged.gameId)?.customs.some((c) => c.id === merged.before.id && c.merged)

  const replace = (gameId: GameId, event: CustomEvent) => updateCustomEvents(gameId, (all) => all.map((c) => (c.id === event.id ? event : c)))

  async function merge(game: GameConfig, dup: Duplicate) {
    await db.transaction('rw', db.settings, async () => {
      const marks = await getGameSetting(game.id, 'eventMarks')
      const after = mergeDuplicate(dup, marks, Date.now())
      await replace(game.id, after.custom)
      if (after.marks !== marks) await setGameSetting(game.id, 'eventMarks', after.marks)
      setMerged({ gameId: game.id, before: dup.custom, name: dup.event.name, marks: after.marks !== marks ? marks : null })
    })
  }
  async function undo() {
    if (!merged) return
    await replace(merged.gameId, merged.before)
    if (merged.marks) await setGameSetting(merged.gameId, 'eventMarks', merged.marks)
    setMerged(null)
  }

  return (
    <>
      {found && (
        <div className="pass-notice duplicate-notice" role="status">
          <b>Is this the same event?</b>
          <ul>
            <li>
              <span>{found.dup.custom.name}</span>
              <span className="muted small">
                Your entry in {found.game.name} · {day(found.dup.shown)}
              </span>
            </li>
            <li>
              <span>{found.dup.event.name}</span>
              <span className="muted small">On the {found.game.name} list · {day(found.dup.event)}</span>
            </li>
          </ul>
          <span className="muted small">Merging leaves one, with the list's dates and your subtitle, Overview choice and Done.</span>
          <div className="actions">
            <button className="primary" onClick={() => void merge(found.game, found.dup)}>
              Merge
            </button>
            <button onClick={() => void replace(found.game.id, keepSeparate(found.dup.custom, found.dup.event))}>Keep both</button>
          </div>
        </div>
      )}
      {merged && stillMerged && (
        <UndoBar change={merged} ms={8000} onClose={() => setMerged(null)}>
          <span>
            Merged into <b>{merged.name}</b>
          </span>
          <button className="link" onClick={() => void undo()}>
            Undo
          </button>
        </UndoBar>
      )}
    </>
  )
}
