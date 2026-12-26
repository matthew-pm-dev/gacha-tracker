import type { GameId, UtilitiesConfig } from '../games/types'
import { RecruitHelper } from './RecruitHelper'

/** The Utilities tab: small helpers for playing the game, one after another. */
export function UtilitiesView({ gameId, cfg }: { gameId: GameId; cfg: UtilitiesConfig }) {
  return <div className="utilities">{cfg.recruit && <RecruitHelper gameId={gameId} cfg={cfg.recruit} />}</div>
}
