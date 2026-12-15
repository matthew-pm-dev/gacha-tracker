import Dexie, { type EntityTable } from 'dexie'
import type { CustomItem, FxRateRow, Purchase, SettingRow, SnapshotRow } from './types'

export class TrackerDB extends Dexie {
  purchases!: EntityTable<Purchase, 'id'>
  customItems!: EntityTable<CustomItem, 'id'>
  settings!: EntityTable<SettingRow, 'key'>
  fxRates!: EntityTable<FxRateRow, 'key'>
  snapshots!: EntityTable<SnapshotRow, 'id'>

  constructor(name = 'gacha-tracker') {
    super(name)
    // Bump the version and add an upgrade step whenever the schema changes.
    this.version(1).stores({
      purchases: 'id, gameId, date, [gameId+date]',
      customItems: 'id, gameId',
      settings: 'key',
      fxRates: 'key',
      snapshots: 'id, createdAt',
    })
  }
}

export const db = new TrackerDB()

/** Tables that hold the user's data (included in backups). fxRates is a cache and is left out. */
export const DATA_TABLES = ['purchases', 'customItems', 'settings'] as const
