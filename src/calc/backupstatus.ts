/** Days without a backup until the check mark turns into a warning, and the warning turns red. */
export const STALE_BACKUP_DAYS = 7
export const URGENT_BACKUP_DAYS = 30

export interface BackupTimes {
  /** Time of the last backup, or null if there never was one. */
  lastBackupAt: string | null
  /** Without any backup: when the app was first opened, which the days count from instead. */
  waitingSince: string | null
  /** What `since` was when the red warning was dismissed. */
  dismissedFor: string | null
}

export interface BackupStatus {
  /** `urgent` is the red warning. Once dismissed it's a normal `warn` until the next backup gets that old. */
  level: 'ok' | 'warn' | 'urgent'
  text: string
  /** What the days count from. Dismissing stores this, so a new backup makes the red warning possible again. */
  since: string | null
}

export function backupStatus({ lastBackupAt, waitingSince, dismissedFor }: BackupTimes, now = Date.now()): BackupStatus {
  const since = lastBackupAt ?? waitingSince
  const days = since ? Math.max(0, Math.floor((now - Date.parse(since)) / 86_400_000)) : 0
  if (days >= URGENT_BACKUP_DAYS && since !== dismissedFor) {
    return { level: 'urgent', text: lastBackupAt ? `No backup for ${days} days!` : 'Never backed up!', since }
  }
  if (!lastBackupAt) return { level: 'warn', text: 'Never backed up', since }
  return {
    level: days >= STALE_BACKUP_DAYS ? 'warn' : 'ok',
    text: days === 0 ? 'Backed up today' : `Last backup ${days}d ago`,
    since,
  }
}
