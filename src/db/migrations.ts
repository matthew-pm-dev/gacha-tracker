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
  return raw
}
