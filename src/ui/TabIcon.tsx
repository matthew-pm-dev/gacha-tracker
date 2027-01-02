import type { GearConfig } from '../games/gear/types'
import type { TabId } from '../games/tabs'

/** Placeholder drawings for the sidebar's quick links; each game's own icons come with the themed UI. */
const PATHS: Partial<Record<Exclude<TabId, 'loadouts'>, string>> = {
  // Bar chart
  summary: 'M4 20h16M7 16v-5M12 16V5M17 16V9',
  // Stack of coins
  pulls: 'M5 7a7 3 0 1 0 14 0a7 3 0 1 0-14 0M5 7v5c0 1.7 3.1 3 7 3s7-1.3 7-3V7M5 12v5c0 1.7 3.1 3 7 3s7-1.3 7-3v-5',
  // Star
  'pull-history': 'M12 3.5l2.6 5.4 5.9.8-4.3 4.1 1 5.9-5.2-2.8-5.2 2.8 1-5.9-4.3-4.1 5.9-.8z',
  // Calendar
  events: 'M4 6h16v14H4zM4 10.5h16M8.5 3.5V8M15.5 3.5V8',
  // Wrench
  utilities: 'M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.8-3.8a6 6 0 0 1-7.9 7.9l-6.9 6.9a2.1 2.1 0 0 1-3-3l6.9-6.9a6 6 0 0 1 7.9-7.9z',
}

/** What a game saves builds of: each game's own. */
const GEAR_PATHS: Record<GearConfig['icon'], string> = {
  flower: 'M12 9.5a2.5 2.5 0 1 0 0 5a2.5 2.5 0 1 0 0-5M12 9.5c-3-2.500-2-6 0-6s3 3.500 0 6M14.400 11.200c1.500-3.600 5.100-3.700 5.700-1.800s-2.400 4-5.700 1.800M13.500 14c3.900.300 5.100 3.700 3.500 4.800s-4.600-1-3.500-4.800M10.500 14c1.100 3.800-1.900 5.900-3.500 4.800s-.400-4.500 3.500-4.800M9.600 11.200c-3.300 2.200-6.300.100-5.700-1.800s4.200-1.800 5.700 1.800',
  // Like a record: the edge, the hole in the middle, and a groove on two sides
  disc: 'M12 3a9 9 0 1 0 0 18a9 9 0 1 0 0-18M12 9.5a2.5 2.5 0 1 0 0 5a2.5 2.5 0 1 0 0-5M12 6.3a5.7 5.7 0 0 1 5.7 5.7M12 17.7a5.7 5.7 0 0 1-5.7-5.7',
  gem: 'M7 4h10l4 5.5L12 20.5L3 9.5zM3 9.5h18M8.5 9.5l3.5 11l3.5-11',
}

export function TabIcon({ tab, gear }: { tab: TabId; gear?: Pick<GearConfig, 'icon'> }) {
  return (
    <svg className="tab-icon" viewBox="0 0 24 24" aria-hidden="true">
      <path d={tab === 'loadouts' ? gear && GEAR_PATHS[gear.icon] : PATHS[tab]} />
    </svg>
  )
}
