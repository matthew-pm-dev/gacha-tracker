import type { AddResult, BackupFile } from '../db/backup'

// What the Backups page says about a file: before importing, and after adding one.
// Pulls are the ones counted on the banners. Only some of them have a logged result (often just the
// top rarity), and a banner can have none, so results alone would say too little.

const count = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`
const list = (parts: string[]) => (parts.length > 1 ? `${parts.slice(0, -1).join(', ')} and ${parts.at(-1)}` : (parts[0] ?? ''))

/** "5 purchases and 40 pulls on 2 banners": only what the file has. */
export function fileText(file: Pick<BackupFile, 'purchases' | 'banners' | 'loadouts'>): string {
  const pulls = file.banners.reduce((n, b) => n + b.pulls, 0)
  const parts = [
    file.purchases.length ? count(file.purchases.length, 'purchase') : '',
    file.banners.length ? `${count(pulls, 'pull')} on ${count(file.banners.length, 'banner')}` : '',
    file.loadouts.length ? count(file.loadouts.length, 'artifact build') : '',
  ].filter(Boolean)
  return list(parts) || '0 purchases'
}

/** "Added 40 pulls on 2 banners. Already in the app, so skipped: 2 purchases." */
export function addedText(r: AddResult): string {
  const added = [
    r.added ? count(r.added, 'purchase') : '',
    r.bannersAdded ? `${count(r.bannerPulls, 'pull')} on ${count(r.bannersAdded, 'banner')}` : '',
    r.resultsAdded ? `${count(r.resultsAdded, 'pull result')} on banners you already had` : '',
    r.buildsAdded ? count(r.buildsAdded, 'artifact build') : '',
  ].filter(Boolean)
  const skipped = [r.skipped ? count(r.skipped, 'purchase') : '', r.bannersSkipped ? count(r.bannersSkipped, 'banner') : '', r.buildsSkipped ? count(r.buildsSkipped, 'artifact build') : ''].filter(Boolean)
  return `${added.length ? `Added ${list(added)}.` : 'Nothing new to add.'}${skipped.length ? ` Already in the app, so skipped: ${list(skipped)}.` : ''}`
}
