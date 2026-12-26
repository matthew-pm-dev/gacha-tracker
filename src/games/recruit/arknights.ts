import data from './arknights.json'
import type { RecruitConfig, RecruitData } from './types'

// Which stars each timer can give is in the game's data (recruitRarityTable): 1★ to 4★ below 4:00,
// 2★ to 5★ from 4:00, 3★ to 5★ from 7:40. The updater stops if 9:00, 3:50 or the special tags change.
export const arknightsRecruit: RecruitConfig = {
  ...(data as unknown as RecruitData),
  maxTags: 3,
  timer: { label: '9:00', stars: [3, 5] },
  only: [
    { tag: 'Top Operator', stars: 6 },
    { tag: 'Senior Operator', stars: 5 },
  ],
  goodStars: 4,
  robotTimer: { label: '3:50', stars: [1, 4] },
  robotStars: 1,
}
