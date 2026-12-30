import Dexie, { type EntityTable } from 'dexie'
import { migrateBannerV5, migrateChannelId, migrateSettingV2 } from './migrations'
import type { Banner, CustomItem, FxRateRow, GearPiece, Loadout, Pull, Purchase, RosterEntry, SettingRow, SnapshotRow } from './types'

export class TrackerDB extends Dexie {
  purchases!: EntityTable<Purchase, 'id'>
  customItems!: EntityTable<CustomItem, 'id'>
  settings!: EntityTable<SettingRow, 'key'>
  fxRates!: EntityTable<FxRateRow, 'key'>
  snapshots!: EntityTable<SnapshotRow, 'id'>
  banners!: EntityTable<Banner, 'id'>
  pulls!: EntityTable<Pull, 'id'>
  gear!: EntityTable<GearPiece, 'id'>
  loadouts!: EntityTable<Loadout, 'id'>
  roster!: EntityTable<RosterEntry, 'id'>

  constructor(name = 'gacha-tracker') {
    super(name)
    // Bump the version and add an upgrade step whenever the schema or stored data format changes.
    // Keep upgrade logic in migrations.ts so backup import can reuse it.
    const stores = {
      purchases: 'id, gameId, date, [gameId+date]',
      customItems: 'id, gameId',
      settings: 'key',
      fxRates: 'key',
      snapshots: 'id, createdAt',
    }
    this.version(1).stores(stores)
    this.version(2)
      .stores(stores)
      .upgrade(async (tx) => {
        await tx
          .table<Purchase>('purchases')
          .toCollection()
          .modify((p) => {
            p.channelId = migrateChannelId(p.channelId)
          })
        const settings = await tx.table<SettingRow>('settings').toArray()
        await tx.table<SettingRow>('settings').bulkPut(settings.map(migrateSettingV2))
      })
    // v3: purchases bought with a game currency (paidWith), missed bonuses on lines. Both optional,
    // so existing data needs no change.
    this.version(3).stores(stores)
    // v4: pull tracking (banner runs and pulls). New tables only.
    const withPulls = { ...stores, banners: 'id, gameId, startDate', pulls: 'id, gameId, bannerId' }
    this.version(4).stores(withPulls)
    // v5: HI3's part 1 equipment banners have their own type.
    this.version(5)
      .stores(withPulls)
      .upgrade(async (tx) => {
        const banners = await tx.table<Banner>('banners').toArray()
        await tx.table<Banner>('banners').bulkPut(banners.map(migrateBannerV5))
      })
    // v6: pulls bought in a spark shop (spark). Optional, so existing data needs no change.
    this.version(6).stores(withPulls)
    // v7: saved gear builds. New tables only.
    this.version(7).stores({ ...withPulls, gear: 'id, gameId', loadouts: 'id, gameId' })
    // v8: the characters builds are made for. New table only.
    this.version(8).stores({ ...withPulls, gear: 'id, gameId', loadouts: 'id, gameId', roster: 'id, gameId' })
    // v9: several entries for one banner (pulledFrom, joined). Both optional, so existing data needs no change.
    this.version(9).stores({ ...withPulls, gear: 'id, gameId', loadouts: 'id, gameId', roster: 'id, gameId' })
    // v10: the order of a character's builds (order). Optional, so existing data needs no change.
    this.version(10).stores({ ...withPulls, gear: 'id, gameId', loadouts: 'id, gameId', roster: 'id, gameId' })
    // v11: builds by element (loadout.element; roster.element, look, recommendedFor). All optional, so existing data needs no change.
    this.version(11).stores({ ...withPulls, gear: 'id, gameId', loadouts: 'id, gameId', roster: 'id, gameId' })
    // v12: the beta tag (gear, loadouts, roster). Optional, so existing data needs no change.
    this.version(12).stores({ ...withPulls, gear: 'id, gameId', loadouts: 'id, gameId', roster: 'id, gameId' })
  }
}

export const db = new TrackerDB()

/** Tables that hold the user's data (included in backups). fxRates is a cache and is left out. */
export const DATA_TABLES = ['purchases', 'customItems', 'settings', 'banners', 'pulls', 'gear', 'loadouts', 'roster'] as const
