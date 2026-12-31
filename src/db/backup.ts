import { z } from 'zod'
import { todayISO } from '../lib/dates'
import { newId } from '../lib/id'
import { orphanItems } from '../calc/items'
import { sortRuns } from '../calc/pulls'
import { addSets, type CustomSet } from '../calc/customsets'
import { addTeams, type Team } from '../calc/teams'
import { GAMES } from '../games'
import { db } from './db'
import type { Banner, CustomItem, Pull, Purchase } from './types'
import { migrateBackup } from './migrations'
import { DEVICE_ONLY_KEYS, setGlobalSetting, updateGameSetting } from './settings'

// Backups are plain JSON files with a format version, so they stay readable
// and can be upgraded when the data format changes.

export const BACKUP_FORMAT = 12
const MAX_SNAPSHOTS = 10
const MAX_FOLDER_FILES = 30

const grants = z.record(z.string(), z.number())

const purchaseSchema = z.object({
  id: z.string(),
  gameId: z.enum(['zzz', 'genshin', 'hsr', 'hi3', 'endfield', 'arknights']),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  channelId: z.string(),
  otherSource: z.string().optional(),
  patch: z.string(),
  note: z.string(),
  gift: z.boolean(),
  paidAmount: z.number().int(),
  paidCurrency: z.enum(['CAD', 'USD', 'JPY']),
  fxRate: z.number().nullable(),
  fxDate: z.string().nullable(),
  fxFee: z.number(),
  bankAmount: z.number().int().nullable(),
  bonusGrants: grants,
  paidWith: z.string().optional(),
  lines: z.array(
    z.object({
      itemId: z.string(),
      name: z.string(),
      category: z.enum(['subscription', 'battlepass', 'topup', 'bundle', 'other']),
      qty: z.number().int().positive(),
      unitPrice: z.number().int(),
      firstTimeDouble: z.boolean(),
      missed: z.number().int().nonnegative().optional(),
      grants,
    }),
  ),
  createdAt: z.string(),
  updatedAt: z.string(),
})

const customItemSchema = z.object({
  id: z.string(),
  gameId: purchaseSchema.shape.gameId,
  name: z.string(),
  category: purchaseSchema.shape.lines.element.shape.category,
  price: z.number().int(),
  otherPrices: z.record(z.string(), z.number().int()).optional(),
  promoBase: z.number().optional(),
  grants,
  firstTimeGrants: grants.optional(),
  durationDays: z.number().optional(),
  retired: z.boolean().optional(),
  paidWith: z.string().optional(),
})

const bannerSchema = z.object({
  id: z.string(),
  gameId: purchaseSchema.shape.gameId,
  type: z.string(),
  name: z.string(),
  startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  featured: z.array(z.string()),
  featuredMinor: z.array(z.string()),
  startPity: z.number().int().nonnegative(),
  startGuaranteed: z.boolean(),
  pulls: z.number().int().nonnegative(),
  note: z.string().optional(),
  pulledFrom: z.string().optional(),
  joined: z
    .array(
      z.object({
        id: z.string(),
        after: z.number().int().nonnegative(),
        startPity: z.number().int().nonnegative(),
        startGuaranteed: z.boolean(),
        pulledFrom: z.string().optional(),
        createdAt: z.string(),
      }),
    )
    .optional(),
  createdAt: z.string(),
  updatedAt: z.string(),
})

const pullSchema = z.object({
  id: z.string(),
  gameId: purchaseSchema.shape.gameId,
  bannerId: z.string(),
  n: z.number().int().nonnegative(),
  free: z.boolean().optional(),
  spark: z.number().int().nonnegative().optional(),
  name: z.string(),
  rarity: z.number().int(),
  kind: z.enum(['character', 'weapon', 'stigmata', 'astralop']),
  dupe: z.union([z.literal('new'), z.literal('unknown'), z.number().int().nonnegative()]).optional(),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  createdAt: z.string(),
})

const gearSchema = z.object({
  id: z.string(),
  gameId: purchaseSchema.shape.gameId,
  slot: z.string(),
  set: z.string(),
  main: z.string(),
  stars: z.number().int(),
  substats: z.array(z.object({ id: z.string(), value: z.number() })),
  createdAt: z.string(),
  beta: z.boolean().optional(),
})

const loadoutSchema = z.object({
  id: z.string(),
  gameId: purchaseSchema.shape.gameId,
  character: z.string(),
  element: z.string().optional(),
  name: z.string(),
  pieces: z.record(z.string(), z.string()),
  order: z.number().optional(),
  createdAt: z.string(),
  updatedAt: z.string(),
  beta: z.boolean().optional(),
})

const rosterSchema = z.object({ id: z.string(), gameId: purchaseSchema.shape.gameId, character: z.string(), createdAt: z.string(), pinned: z.boolean().optional(), recommended: z.record(z.string(), z.boolean()).optional(), recommendedFor: z.record(z.string(), z.record(z.string(), z.boolean())).optional(), element: z.string().optional(), look: z.string().optional(), beta: z.boolean().optional() })

const backupSchema = z.object({
  app: z.literal('gacha-tracker'),
  format: z.number().int().max(BACKUP_FORMAT),
  /** "add": purchases to add to what's there (e.g. converted from old sheets), instead of a full backup. */
  kind: z.enum(['backup', 'add']).optional(),
  exportedAt: z.string(),
  purchases: z.array(purchaseSchema),
  customItems: z.array(customItemSchema),
  banners: z.array(bannerSchema).default([]),
  pulls: z.array(pullSchema).default([]),
  gear: z.array(gearSchema).default([]),
  loadouts: z.array(loadoutSchema).default([]),
  roster: z.array(rosterSchema).default([]),
  settings: z.array(z.object({ key: z.string(), value: z.unknown() })),
})

export type BackupFile = z.infer<typeof backupSchema>

/** What adding a file put in (and skipped because it was already there). */
export interface AddResult {
  added: number
  skipped: number
  /** Logged results: not every pull has one. */
  pullsAdded: number
  pullsSkipped: number
  bannersAdded: number
  /** Already there. They can still get results from the file. */
  bannersSkipped: number
  /** Pulls counted on the banners added, with or without a logged result. */
  bannerPulls: number
  /** The logged results that went to banners already there. */
  resultsAdded: number
  buildsAdded: number
  buildsSkipped: number
}

export async function exportData(): Promise<string> {
  const [purchases, customItems, settings, banners, pulls, gear, loadouts, roster] = await Promise.all([
    db.purchases.toArray(),
    db.customItems.toArray(),
    db.settings.toArray(),
    db.banners.toArray(),
    db.pulls.toArray(),
    db.gear.toArray(),
    db.loadouts.toArray(),
    db.roster.toArray(),
  ])
  const file: BackupFile = {
    app: 'gacha-tracker',
    format: BACKUP_FORMAT,
    exportedAt: new Date().toISOString(),
    purchases,
    customItems,
    banners,
    pulls,
    gear,
    loadouts,
    roster,
    settings: settings.filter((s) => !DEVICE_ONLY_KEYS.includes(s.key) && !s.key.startsWith('lastBackup')),
  }
  return JSON.stringify(file, null, 1)
}

/** Validates a backup without importing it. Throws with a readable message if invalid. */
export function parseBackup(json: string): BackupFile {
  let raw: unknown
  try {
    raw = JSON.parse(json)
  } catch {
    throw new Error('This file is not valid JSON.')
  }
  const result = backupSchema.safeParse(migrateBackup(raw))
  if (!result.success) {
    const first = result.error.issues[0]
    throw new Error(`This doesn't look like a Gacha Tracker backup (${first.path.join('.')}: ${first.message}).`)
  }
  return result.data
}

/** Replaces all data with a backup. Takes a restore point first. */
export async function importData(json: string): Promise<BackupFile> {
  const file = parseBackup(json)
  await createSnapshot('Before import')
  await db.transaction('rw', [db.purchases, db.customItems, db.settings, db.banners, db.pulls, db.gear, db.loadouts, db.roster], async () => {
    await db.purchases.clear()
    await db.customItems.clear()
    await db.banners.clear()
    await db.pulls.clear()
    await db.gear.clear()
    await db.loadouts.clear()
    await db.gear.bulkPut(file.gear)
    await db.loadouts.bulkPut(file.loadouts)
    await db.roster.clear()
    await db.roster.bulkPut(file.roster)
    await db.banners.bulkPut(file.banners)
    await db.pulls.bulkPut(file.pulls)
    const keep = await db.settings.filter((s) => DEVICE_ONLY_KEYS.includes(s.key) || s.key.startsWith('lastBackup')).toArray()
    await db.settings.clear()
    await db.purchases.bulkPut(file.purchases)
    await db.customItems.bulkPut(file.customItems)
    await db.settings.bulkPut([...file.settings, ...keep])
  })
  await adoptOrphanItems()
  return file
}

/** Same game, date, items and amount paid: treated as the same purchase when adding. */
function purchaseKey(p: Purchase): string {
  const items = p.lines.map((l) => `${l.itemId}x${l.qty}`).sort().join(',')
  return `${p.gameId}|${p.date}|${items}|${p.paidAmount}${p.paidCurrency}`
}

/**
 * Adds a file's purchases and items to the current data, keeping everything already there.
 * Purchases already in the app (same id, or same game, date, items and amount) are skipped,
 * so adding the same file twice changes nothing. Takes a restore point first.
 */
export async function addData(json: string): Promise<AddResult> {
  const file = parseBackup(json)
  await createSnapshot('Before adding purchases')
  let added = 0
  let runs: AddedRuns = { pullsAdded: 0, bannersAdded: 0, bannerPulls: 0, resultsAdded: 0 }
  let buildsAdded = 0
  await db.transaction('rw', [db.purchases, db.customItems, db.settings, db.banners, db.pulls, db.gear, db.loadouts, db.roster], async () => {
    const existing = await db.purchases.toArray()
    const ids = new Set(existing.map((p) => p.id))
    const keys = new Set(existing.map(purchaseKey))
    const fresh = file.purchases.filter((p) => !ids.has(p.id) && !keys.has(purchaseKey(p)))
    const current = await db.customItems.toArray()
    const taken = new Map(current.map((i) => [i.id, i.gameId]))
    const newItems: CustomItem[] = []
    for (const item of file.customItems) {
      const owner = taken.get(item.id)
      if (owner === item.gameId) continue // already there
      // The same id belongs to another game's item: add this one under a new id.
      const id = owner ? freeItemId(item.gameId, item.id, taken) : item.id
      if (id !== item.id) renameLines(fresh, item.gameId, item.id, id)
      taken.set(id, item.gameId)
      newItems.push({ ...item, id })
    }
    await db.purchases.bulkAdd(fresh)
    added = fresh.length
    await db.customItems.bulkAdd(newItems)
    runs = await addPulls(file.banners, file.pulls)
    const has = new Set([...(await db.gear.toCollection().primaryKeys()), ...(await db.loadouts.toCollection().primaryKeys())] as string[])
    await db.gear.bulkAdd(file.gear.filter((g) => !has.has(g.id)))
    const builds = file.loadouts.filter((l) => !has.has(l.id))
    await db.loadouts.bulkAdd(builds)
    buildsAdded = builds.length
    const known = new Set(await db.roster.toCollection().primaryKeys()) // the same character has the same id
    await db.roster.bulkAdd(file.roster.filter((r) => !known.has(r.id)))
    // Teams go with the characters, and custom sets with the artifacts. They're kept as settings; other settings stay as they are here.
    for (const { id } of GAMES) {
      const teams = file.settings.find((s) => s.key === `game.${id}.teams`)?.value
      if (Array.isArray(teams) && teams.length) await updateGameSetting(id, 'teams', (have) => addTeams(have, teams as Team[]))
      const sets = file.settings.find((s) => s.key === `game.${id}.customSets`)?.value
      if (Array.isArray(sets) && sets.length) await updateGameSetting(id, 'customSets', (have) => addSets(have, sets as CustomSet[]))
    }
  })
  await adoptOrphanItems()
  return {
    added,
    skipped: file.purchases.length - added,
    ...runs,
    pullsSkipped: file.pulls.length - runs.pullsAdded,
    bannersSkipped: file.banners.length - runs.bannersAdded,
    buildsAdded,
    buildsSkipped: file.loadouts.length - buildsAdded,
  }
}

/** Same game, type, name and start date: the same banner run when adding. */
function bannerKey(b: Banner): string {
  return `${b.gameId}|${b.type}|${b.name}|${b.startDate}`
}

type AddedRuns = Pick<AddResult, 'pullsAdded' | 'bannersAdded' | 'bannerPulls' | 'resultsAdded'>

/**
 * Adds banner runs and their pulls. A run already there (same id, or same game, type, name and
 * start date) keeps its pulls; the file's pulls for it are added only if not there yet
 * (same id, or same pull number and name). A banner can have several entries: those are told apart
 * by their order, and one that was merged since goes to where its pulls are now. Returns what was added.
 */
async function addPulls(banners: Banner[], pulls: Pull[]): Promise<AddedRuns> {
  const existing = await db.banners.toArray()
  const byId = new Map(existing.map((b) => [b.id, b]))
  /** Each banner with its key and which entry of that banner it is. */
  const keyed = (list: Banner[]) => {
    const seen = new Map<string, number>()
    return sortRuns(list).map((b) => {
      const nth = seen.get(bannerKey(b)) ?? 0
      seen.set(bannerKey(b), nth + 1)
      return [`${bannerKey(b)}|${nth}`, b] as const
    })
  }
  const byKey = new Map(keyed(existing))
  const merged = new Map(existing.flatMap((b) => (b.joined ?? []).map((j) => [j.id, { id: b.id, after: j.after }] as const)))
  const target = new Map<string, { id: string; after: number }>() // file banner id → banner id in the app, and the pulls before it there
  const fresh: Banner[] = []
  for (const [nthKey, b] of keyed(banners)) {
    const into = merged.get(b.id)
    const have = byId.get(b.id) ?? byKey.get(nthKey)
    if (into) target.set(b.id, into)
    else if (have) target.set(b.id, { id: have.id, after: 0 })
    else {
      target.set(b.id, { id: b.id, after: 0 })
      fresh.push(b)
    }
  }
  const ids = new Set((await db.pulls.toCollection().primaryKeys()) as string[])
  const key = (p: Pull) => `${p.bannerId}|${p.n}|${p.name}|${p.free ?? false}|${p.spark ?? ''}`
  const keys = new Set((await db.pulls.toArray()).map(key))
  const newPulls = pulls
    .filter((p) => target.has(p.bannerId))
    .map((p) => ({ ...p, bannerId: target.get(p.bannerId)!.id, n: p.n + target.get(p.bannerId)!.after }))
    .filter((p) => !ids.has(p.id) && !keys.has(key(p)))
  await db.banners.bulkAdd(fresh)
  await db.pulls.bulkAdd(newPulls)
  const freshIds = new Set(fresh.map((b) => b.id))
  return {
    pullsAdded: newPulls.length,
    bannersAdded: fresh.length,
    bannerPulls: fresh.reduce((n, b) => n + b.pulls, 0),
    resultsAdded: newPulls.filter((p) => !freshIds.has(p.bannerId)).length,
  }
}

// ---- Items only found in purchases ----

/**
 * After an import: adds items that the imported purchases use but the app doesn't list
 * (removed from the built-in list, or missing from the file) as custom items. Only run on
 * import, so an item the user removes from their list stays removed.
 */
export async function adoptOrphanItems(): Promise<number> {
  return db.transaction('rw', db.purchases, db.customItems, async () => {
    const [purchases, custom] = await Promise.all([db.purchases.toArray(), db.customItems.toArray()])
    const found = GAMES.flatMap((g) => orphanItems(g, custom, purchases))
    // Item ids are only unique within a game, but saved items share one list:
    // an id another game's item already uses gets a new one, and the purchases follow it.
    const taken = new Map(custom.map((i) => [i.id, i.gameId]))
    const changed = new Set<Purchase>()
    for (const item of found) {
      if (taken.has(item.id)) {
        const id = freeItemId(item.gameId, item.id, taken)
        for (const p of renameLines(purchases, item.gameId, item.id, id)) changed.add(p)
        item.id = id
      }
      taken.set(item.id, item.gameId)
    }
    if (changed.size) await db.purchases.bulkPut([...changed])
    if (found.length) await db.customItems.bulkAdd(found)
    return found.length
  })
}

/** An item id not yet used by any saved item, based on the game and the original id. */
function freeItemId(gameId: string, id: string, taken: Map<string, string>): string {
  let candidate = `${gameId}-${id}`
  for (let n = 2; taken.has(candidate); n++) candidate = `${gameId}-${id}-${n}`
  return candidate
}

/** Points one game's purchase lines from one item id to another. Returns the purchases changed. */
function renameLines(purchases: Purchase[], gameId: string, from: string, to: string): Purchase[] {
  const changed: Purchase[] = []
  for (const p of purchases) {
    if (p.gameId !== gameId || !p.lines.some((l) => l.itemId === from)) continue
    p.lines = p.lines.map((l) => (l.itemId === from ? { ...l, itemId: to } : l))
    changed.push(p)
  }
  return changed
}

// ---- Deleting data ----

/**
 * Deletes one game's purchases, own items and settings. Takes a restore point first,
 * so it can be undone from the Backups page.
 */
export async function deleteGameData(gameId: Purchase['gameId'], gameName: string): Promise<number> {
  await createSnapshot(`Before deleting ${gameName} data`)
  let count = 0
  await db.transaction('rw', [db.purchases, db.customItems, db.settings, db.banners, db.pulls, db.gear, db.loadouts, db.roster], async () => {
    count = await db.purchases.where('gameId').equals(gameId).delete()
    await db.banners.where('gameId').equals(gameId).delete()
    await db.pulls.where('gameId').equals(gameId).delete()
    await db.gear.where('gameId').equals(gameId).delete()
    await db.loadouts.where('gameId').equals(gameId).delete()
    await db.roster.where('gameId').equals(gameId).delete()
    await db.customItems.where('gameId').equals(gameId).delete()
    await db.settings.where('key').startsWith(`game.${gameId}.`).delete()
  })
  return count
}

/**
 * Deletes everything the app has stored in this browser, restore points and the backup
 * folder connection included, as if it was never used. Backup files already saved stay.
 */
export async function deleteAllData(): Promise<void> {
  await Promise.all(db.tables.map((t) => t.clear()))
}

// ---- Restore points (snapshots inside the app) ----

export async function createSnapshot(reason: string): Promise<void> {
  const data = await exportData()
  await db.snapshots.add({ id: newId(), createdAt: new Date().toISOString(), reason, data })
  const all = await db.snapshots.orderBy('createdAt').primaryKeys() // not the data: that's a full copy each
  const extra = all.length - MAX_SNAPSHOTS
  if (extra > 0) await db.snapshots.bulkDelete(all.slice(0, extra))
}

export interface SnapshotInfo {
  id: string
  createdAt: string
  reason: string
  purchases: number
}

/** The restore points, newest first, without their data. Read one at a time, because each is a full copy. */
export async function listSnapshots(): Promise<SnapshotInfo[]> {
  const list: SnapshotInfo[] = []
  await db.snapshots
    .orderBy('createdAt')
    .reverse()
    .each(({ data, ...info }) => {
      let purchases = 0
      try {
        purchases = (JSON.parse(data) as { purchases: unknown[] }).purchases.length
      } catch {
        /* unreadable: still listed */
      }
      list.push({ ...info, purchases })
    })
  return list
}

export async function restoreSnapshot(id: string): Promise<void> {
  const snap = await db.snapshots.get(id)
  if (!snap) throw new Error('Restore point not found.')
  await importData(snap.data) // importData takes a "Before import" snapshot of the current state first
}

/** Takes one automatic snapshot per day, on app start. */
export async function dailySnapshot(): Promise<void> {
  const last = await db.snapshots.orderBy('createdAt').last()
  const hasData = (await db.purchases.count()) + (await db.pulls.count()) + (await db.loadouts.count()) + (await db.roster.count()) > 0
  if (hasData && (!last || last.createdAt.slice(0, 10) < todayISO())) {
    await createSnapshot('Daily automatic')
  }
}

// ---- Download / upload ----

export async function downloadBackup(): Promise<void> {
  const json = await exportData()
  const blob = new Blob([json], { type: 'application/json' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = `gacha-tracker-${todayISO()}.json`
  a.click()
  URL.revokeObjectURL(url)
  await setGlobalSetting('lastBackupAt', new Date().toISOString())
  await setGlobalSetting('lastBackupKind', 'file')
}

// ---- Automatic backups to a folder (Chrome / Edge File System Access API) ----

// Minimal typings: these APIs aren't in TypeScript's DOM lib yet.
interface PermissionHandle {
  queryPermission(opts: { mode: 'readwrite' }): Promise<PermissionState>
  requestPermission(opts: { mode: 'readwrite' }): Promise<PermissionState>
}
type DirHandle = FileSystemDirectoryHandle & PermissionHandle & { values(): AsyncIterable<FileSystemHandle> }

export function folderBackupSupported(): boolean {
  return typeof window !== 'undefined' && 'showDirectoryPicker' in window
}

export async function getBackupFolder(): Promise<DirHandle | null> {
  const row = await db.settings.get('backupDirHandle')
  return (row?.value as DirHandle | undefined) ?? null
}

export async function chooseBackupFolder(): Promise<string> {
  const picker = (window as unknown as { showDirectoryPicker(o: object): Promise<DirHandle> }).showDirectoryPicker
  const handle = await picker({ id: 'gacha-tracker-backups', mode: 'readwrite' })
  await db.settings.put({ key: 'backupDirHandle', value: handle })
  await writeFolderBackup()
  return handle.name
}

export async function forgetBackupFolder(): Promise<void> {
  await db.settings.delete('backupDirHandle')
}

export type FolderState = 'none' | 'ready' | 'needs-permission'

export async function backupFolderState(): Promise<FolderState> {
  const h = await getBackupFolder()
  if (!h) return 'none'
  return (await h.queryPermission({ mode: 'readwrite' })) === 'granted' ? 'ready' : 'needs-permission'
}

/** Must be called from a click: browsers only allow permission prompts after a user gesture. */
export async function reconnectBackupFolder(): Promise<boolean> {
  const h = await getBackupFolder()
  if (!h) return false
  const ok = (await h.requestPermission({ mode: 'readwrite' })) === 'granted'
  if (ok) await writeFolderBackup()
  return ok
}

/** Writes today's backup file (overwriting today's earlier one) and prunes old files. */
export async function writeFolderBackup(): Promise<boolean> {
  const h = await getBackupFolder()
  if (!h || (await h.queryPermission({ mode: 'readwrite' })) !== 'granted') return false
  const json = await exportData()
  const file = await h.getFileHandle(`gacha-tracker-${todayISO()}.json`, { create: true })
  const w = await file.createWritable()
  await w.write(json)
  await w.close()
  const names: string[] = []
  for await (const entry of h.values()) {
    if (entry.kind === 'file' && /^gacha-tracker-\d{4}-\d{2}-\d{2}\.json$/.test(entry.name)) names.push(entry.name)
  }
  names.sort()
  for (const old of names.slice(0, Math.max(0, names.length - MAX_FOLDER_FILES))) await h.removeEntry(old)
  await setGlobalSetting('lastBackupAt', new Date().toISOString())
  await setGlobalSetting('lastBackupKind', 'folder')
  return true
}

// ---- Persistent storage ----

export async function requestPersistence(): Promise<boolean> {
  if (!navigator.storage?.persist) return false
  if (await navigator.storage.persisted()) return true
  return navigator.storage.persist()
}

export async function isPersisted(): Promise<boolean> {
  return (await navigator.storage?.persisted?.()) ?? false
}
