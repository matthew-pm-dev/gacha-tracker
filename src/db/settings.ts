import type { EventMark, EventPhases, TaskPlaces } from '../calc/events'
import type { CustomSet } from '../calc/customsets'
import { dropOld, type CustomEvent } from '../calc/customevents'
import { CARD_ROWS, type CardSize, type SeenRound } from '../calc/eventcards'
import type { RosterSort } from '../calc/loadouts'
import type { Worn } from '../calc/conflicts'
import type { Team } from '../calc/teams'
import type { DoubleOverride } from '../calc/summary'
import { useLiveQuery } from 'dexie-react-hooks'
import { useMemo } from 'react'
import { getGame } from '../games'
import { ART_DIM, type CardGraphicsSetting } from '../games/cardart'
import type { GameId } from '../games/types'
import type { CustomChannel } from '../calc/channels'
import type { CurrencyCode } from '../lib/money'
import { db } from './db'

// Typed key-value settings. Global keys are fixed; per-game keys are built with gameKey().

export interface GameSettings {
  /** Price overrides (minor units), keyed by item id for CAD or `${itemId}:${currency}` (see calc/items overrideKey). */
  priceOverrides: Record<string, number>
  /** The user's default "paid in" currency per channel, e.g. Top-Up Center → JPY when always using a VPN. */
  channelCurrency: Record<string, CurrencyCode>
  /** Item ids hidden from the add-purchase dropdown. */
  hiddenItems: string[]
  /** Retired built-in items the user turned back on (e.g. a one-off bundle that returned). */
  shownItems: string[]
  /** Last paid amount for a single-item purchase, keyed `${channelId}:${currency}:${itemId}`. */
  lastPaid: Record<string, number>
  lastChannel: string | null
  /** When the user started playing the game (blank = unknown). */
  startDate: string | null
  /** Count per-day averages from startDate (true) or from the first purchase (false). */
  useStartDate: boolean
  /** Last time the game reset its first-time top-up doubles. */
  doubleResetDate: string | null
  /** Top-up tiers marked by hand as having their first-time double available or used. */
  doubleOverrides: Record<string, DoubleOverride>
  /** Sales tax added to official home-store prices (games with addsSalesTax only). */
  salesTaxRate: number
  /** Pull bank: currency amounts held (typed in by the user) and when they were last updated. */
  bank: { amounts: Record<string, number>; updatedAt: string | null; planned?: Record<string, boolean | number> }
  /** Pull history display filters: lowest rarity shown (null = the game's second rarity), names hidden, maxed dupes hidden. */
  /** showFiller: fill unlogged pulls with made-up lowest-rarity ones (display only). */
  /** Older data can also have tab, tabs, kinds and several (the banner types shown): not used anymore. */
  pullFilters: {
    minRarity: number | null
    hiddenNames: string[]
    hidePastMax: boolean
    showFiller?: boolean
  }
  /** Pull history: items whose extra copies are tracked (true) or not (false), by lower-case name; overrides PullConfig.copyItems. */
  pullCopies: Record<string, boolean>
  /** Pull history: names the user confirmed are maxed (lower case), for the made-up filler pulls. */
  pullMaxed: string[]
  /** Banners whose several entries the user chose not to merge, by the first entry's id. */
  pullsKeptApart: string[]
  /** The maxed-units dialog was shown once for this game (it opens by itself the first time filling is turned on). */
  pullMaxedAsked: boolean
  /** Expiry date of the last monthly pass whose "ran out" notice was closed (it shows once per expiry). */
  passNoticeSeen: string | null
  /** Events marked as done or ignored on the Events tab. */
  eventMarks: EventMark[]
  /** The phase the user is on, for events that come in phases. */
  eventPhases: EventPhases
  /** Where the user said they are in events with one task a week. */
  taskPlaces: TaskPlaces
  /** Events always shown on the Overview (pinKey in calc/events). */
  eventPins: string[]
  /** Content that just started over whose "New" tag on the Overview the user has seen. */
  eventsSeen: SeenRound[]
  /** The user's own entries on the Events tab. */
  customEvents: CustomEvent[]
  /** What the recruitment helper lists besides the good combos. */
  recruitShow: { robots: boolean; threeStars: boolean }
  /** Order of the characters on the Loadouts tab. */
  rosterSort: RosterSort
  /** Loadouts: opens the overlay on top of the game when sharing starts. */
  useOverlay: boolean
  /** Loadouts: characters played together. */
  teams: Team[]
  /** Loadouts: what the first page lists. */
  loadoutsView: 'characters' | 'teams'
  /** Loadouts: the team editor lists only the characters the player added. */
  addedOnly: boolean
  /** Loadouts: offers characters who are announced but not out. Ones the player added stay either way. */
  showUpcoming: boolean
  /** Loadouts: artifact sets the player added, for ones the app doesn't have yet. */
  customSets: CustomSet[]
  /** Loadouts: the player is on their beta account. Only counts with `advanced` on. */
  betaMode: boolean
  /** When it was first turned on since the beta data was last deleted. */
  betaSince: string | null
  /** Loadouts: who the artifacts equipped lately went to. Not in backups. */
  justEquipped: Worn[]
}

export const GAME_DEFAULTS: GameSettings = {
  priceOverrides: {},
  channelCurrency: {},
  hiddenItems: [],
  shownItems: [],
  lastPaid: {},
  lastChannel: null,
  startDate: null,
  useStartDate: true,
  doubleResetDate: null,
  doubleOverrides: {},
  salesTaxRate: 0,
  bank: { amounts: {}, updatedAt: null },
  pullFilters: { minRarity: null, hiddenNames: [], hidePastMax: false },
  pullCopies: {},
  pullMaxed: [],
  pullsKeptApart: [],
  pullMaxedAsked: false,
  passNoticeSeen: null,
  eventMarks: [],
  eventPhases: {},
  taskPlaces: {},
  eventPins: [],
  eventsSeen: [],
  customEvents: [],
  recruitShow: { robots: true, threeStars: false },
  rosterSort: 'new',
  useOverlay: true,
  teams: [],
  loadoutsView: 'characters',
  addedOnly: true,
  showUpcoming: false,
  customSets: [],
  betaMode: false,
  betaSince: null,
  justEquipped: [],
}

export interface GlobalSettings {
  /** Card foreign-transaction fee applied to converted estimates (0.025 = 2.5%). */
  fxFee: number
  lastBackupAt: string | null
  lastBackupKind: 'file' | 'folder' | null
  /** When the app was first opened without a backup; the red backup warning counts from it until there is one. */
  lastBackupWaitingSince: string | null
  /** The backup time (or `lastBackupWaitingSince`) the red backup warning was dismissed for. */
  lastBackupDismissedFor: string | null
  /** Third-party sites saved from "Other", shared by all games. */
  customChannels: CustomChannel[]
  /** When the user first played any gacha (for the Overview's all-games per day); null = earliest game start. */
  overallStartDate: string | null
  /** Overview per day counts from when the user started playing (true) or the first purchase (false). */
  overallUseStarted: boolean
  /** Days in the Overview's "current rate" window (30, 91, 182 or 365). */
  overallRateDays: number
  /** Game ids in the user's order for the Overview's cards; empty = the sidebar's order. */
  overviewOrder: string[]
  /** How long the Overview's event cards get. */
  eventCardSize: CardSize
  /** The art behind the Overview's cards: on or off, and how dim. */
  cardGraphics: CardGraphicsSetting
  /** The Pull tracker may ask whether to show a banner's several entries as one. */
  askToMerge: boolean
  /** Shows tools not everyone needs, like custom artifact sets. On until it's turned off, or nobody would find them. What was made with them is hidden when it's off (calc/advanced.ts). */
  advanced: boolean
  /** Loadouts: for how many hours equipping warns about taking an artifact that was just put on someone else. 0: never. */
  wornHours: number
}

export const GLOBAL_DEFAULTS: GlobalSettings = {
  fxFee: 0,
  lastBackupAt: null,
  lastBackupKind: null,
  lastBackupWaitingSince: null,
  lastBackupDismissedFor: null,
  customChannels: [],
  overallStartDate: null,
  overallUseStarted: true,
  overallRateDays: 182,
  overviewOrder: [],
  eventCardSize: { rows: CARD_ROWS, fixed: false },
  cardGraphics: { on: true, dim: ART_DIM.min },
  askToMerge: true,
  advanced: true,
  wornHours: 3,
}

/** Settings rows that must never be exported (not serializable / device-specific). */
const DEVICE_ONLY_KEYS = ['backupDirHandle']
export const isDeviceOnly = (key: string) => DEVICE_ONLY_KEYS.includes(key) || key.endsWith('.justEquipped')

/** The date per-day averages count from: the start date if set and chosen, else null (= first purchase). */
export function perDayStart(s: Pick<GameSettings, 'startDate' | 'useStartDate'>): string | null {
  return s.useStartDate ? s.startDate : null
}

/** Defaults for one game: the shared defaults plus the game's own starting values. */
export function gameDefaults(gameId: GameId): GameSettings {
  const game = getGame(gameId)
  return { ...GAME_DEFAULTS, salesTaxRate: game?.defaultSalesTaxRate ?? GAME_DEFAULTS.salesTaxRate }
}

function gameKey(gameId: GameId, key: keyof GameSettings): string {
  return `game.${gameId}.${key}`
}

export async function getGameSetting<K extends keyof GameSettings>(
  gameId: GameId,
  key: K,
): Promise<GameSettings[K]> {
  const row = await db.settings.get(gameKey(gameId, key))
  return (row?.value as GameSettings[K] | undefined) ?? gameDefaults(gameId)[key]
}

export async function setGameSetting<K extends keyof GameSettings>(
  gameId: GameId,
  key: K,
  value: GameSettings[K],
): Promise<void> {
  await db.settings.put({ key: gameKey(gameId, key), value })
}

/** Changes a setting from what it is at that moment, so two changes right after each other both count. */
export async function updateGameSetting<K extends keyof GameSettings>(gameId: GameId, key: K, change: (value: GameSettings[K]) => GameSettings[K]): Promise<void> {
  await db.transaction('rw', db.settings, async () => setGameSetting(gameId, key, change(await getGameSetting(gameId, key))))
}

/** Changes the user's own events. Old ones are cleared out along the way. */
export async function updateCustomEvents(gameId: GameId, change: (events: CustomEvent[]) => CustomEvent[]): Promise<void> {
  await db.transaction('rw', db.settings, async () => {
    await setGameSetting(gameId, 'customEvents', dropOld(change(await getGameSetting(gameId, 'customEvents')), Date.now()))
  })
}

export function useGameSettings(gameId: GameId): GameSettings {
  const rows = useLiveQuery(
    () => db.settings.where('key').startsWith(`game.${gameId}.`).toArray(),
    [gameId],
  )
  return useMemo(() => {
    const out: GameSettings = gameDefaults(gameId)
    for (const row of rows ?? []) {
      const k = row.key.slice(`game.${gameId}.`.length) as keyof GameSettings
      if (k in GAME_DEFAULTS) (out as unknown as Record<string, unknown>)[k] = row.value
    }
    return out
  }, [rows, gameId])
}

export async function getGlobalSetting<K extends keyof GlobalSettings>(key: K): Promise<GlobalSettings[K]> {
  const row = await db.settings.get(key)
  return (row?.value as GlobalSettings[K] | undefined) ?? GLOBAL_DEFAULTS[key]
}

export async function setGlobalSetting<K extends keyof GlobalSettings>(
  key: K,
  value: GlobalSettings[K],
): Promise<void> {
  await db.settings.put({ key, value })
}

export function useGlobalSetting<K extends keyof GlobalSettings>(key: K): GlobalSettings[K] {
  const row = useLiveQuery(() => db.settings.get(key), [key])
  return (row?.value as GlobalSettings[K] | undefined) ?? GLOBAL_DEFAULTS[key]
}
