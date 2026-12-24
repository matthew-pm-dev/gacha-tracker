import type { PullData } from './types'
import data from './hi3.json'

// Kept up to date by scripts/hi3/update.ts (every day on GitHub): change that or scripts/hi3/gear.json, not the JSON.
// Weapons and stigmata are both Equipment here, and the featured "minor" items are the stigmata.
export default data as unknown as PullData
