import type { GameConfig } from '../games/types'

/**
 * The copyright notices publishers ask for, at the bottom of every page that shows their games. `Layout` puts it on
 * all its pages; a page outside `Layout` has to add it itself. The rules per publisher: docs/FAN-CONTENT.md.
 */
export function LegalNotice({ games }: { games: GameConfig[] }) {
  return (
    <footer className="legal-notice">
      <p>Gacha Tracker is a free, non-commercial fan project. It isn't made, endorsed by or affiliated with the publishers of these games.</p>
      {games.map((g) => (
        <p key={g.id}>
          <a href={g.notice.rules} target="_blank" rel="noreferrer">
            {g.name}
          </a>
          : {g.notice.text}
        </p>
      ))}
    </footer>
  )
}
