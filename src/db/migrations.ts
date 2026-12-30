// Data format upgrades. Each step is used both by the Dexie schema upgrade
// (data already in the browser) and by backup import (older backup files).

/** v1 → v2: "Official (CAD)" became "In-game top-up"; "HoYo web shop (JPY)" became the Top-Up Center. */
const CHANNEL_RENAMES_V2: Record<string, string> = {
  official: 'ingame',
  'official-jpy': 'topup-center',
}

export function migrateChannelId(id: string): string {
  return CHANNEL_RENAMES_V2[id] ?? id
}

/** Settings that contain channel ids: lastChannel (value) and lastPaid (keys `${channel}:${currency}:${item}`). */
export function migrateSettingV2(row: { key: string; value: unknown }): { key: string; value: unknown } {
  if (row.key.endsWith('.lastChannel') && typeof row.value === 'string') {
    return { ...row, value: migrateChannelId(row.value) }
  }
  if (row.key.endsWith('.lastPaid') && row.value && typeof row.value === 'object') {
    const out: Record<string, unknown> = {}
    for (const [k, v] of Object.entries(row.value)) {
      const [channel, ...rest] = k.split(':')
      out[[migrateChannelId(channel), ...rest].join(':')] = v
    }
    return { ...row, value: out }
  }
  return row
}

/** v4 → v5: HI3's equipment banners before 7.3 (part 1) got their own type: the pity rules were different. */
export function migrateBannerV5<T extends { gameId?: string; type?: string; startDate?: string }>(b: T): T {
  const part1 = b.gameId === 'hi3' && b.type === 'equipment' && !!b.startDate && b.startDate < '2024-02-29'
  return part1 ? { ...b, type: 'focused' } : b
}

interface RawBackup {
  format?: number
  purchases?: { channelId?: string }[]
  settings?: { key: string; value: unknown }[]
}

/** Upgrades a parsed backup file in place to the current format. */
export function migrateBackup(raw: unknown): unknown {
  if (!raw || typeof raw !== 'object') return raw
  const b = raw as RawBackup
  if (b.format === 1) {
    for (const p of b.purchases ?? []) if (p.channelId) p.channelId = migrateChannelId(p.channelId)
    b.settings = (b.settings ?? []).map(migrateSettingV2)
    b.format = 2
  }
  // v2 → v3: optional fields added (paidWith, line.missed, item.paidWith); nothing to change.
  if (b.format === 2) b.format = 3
  // v3 → v4: banners and pulls added.
  if (b.format === 3) {
    const r = b as RawBackup & { banners?: unknown[]; pulls?: unknown[] }
    r.banners ??= []
    r.pulls ??= []
    b.format = 4
  }
  if (b.format === 4) {
    const r = b as RawBackup & { banners?: Parameters<typeof migrateBannerV5>[0][] }
    r.banners = (r.banners ?? []).map(migrateBannerV5)
    b.format = 5
  }
  // v5 → v6: optional field added (pull.spark); nothing to change.
  if (b.format === 5) b.format = 6
  // v6 → v7: gear and loadouts added.
  if (b.format === 6) {
    const r = b as RawBackup & { gear?: unknown[]; loadouts?: unknown[] }
    r.gear ??= []
    r.loadouts ??= []
    b.format = 7
  }
  // v7 → v8: roster added.
  if (b.format === 7) {
    const r = b as RawBackup & { roster?: unknown[] }
    r.roster ??= []
    b.format = 8
  }
  // v8 → v9: optional fields added (banner.pulledFrom, banner.joined); nothing to change.
  if (b.format === 8) b.format = 9
  // v9 → v10: optional field added (loadout.order); nothing to change.
  if (b.format === 9) b.format = 10
  // v10 → v11: optional fields added (loadout.element; roster.element, look, recommendedFor); nothing to change.
  if (b.format === 10) b.format = 11
  // v11 → v12: optional field added (gear.beta, loadout.beta, roster.beta); nothing to change.
  if (b.format === 11) b.format = 12
  return raw
}
