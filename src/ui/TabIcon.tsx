import type { TabId } from '../games/tabs'

/** Placeholder drawings for the sidebar's quick links; each game's own icons come with the themed UI. */
const PATHS: Partial<Record<TabId, string>> = {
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

export function TabIcon({ tab }: { tab: TabId }) {
  return (
    <svg className="tab-icon" viewBox="0 0 24 24" aria-hidden="true">
      <path d={PATHS[tab]} />
    </svg>
  )
}
