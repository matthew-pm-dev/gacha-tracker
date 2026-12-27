import { describe, expect, it } from 'vitest'
import { backupStatus, type BackupTimes } from './backupstatus'

const START = '2026-01-01T12:00:00.000Z'
const after = (days: number, from = START) => Date.parse(from) + days * 86_400_000
const backedUp: BackupTimes = { lastBackupAt: START, waitingSince: null, dismissedFor: null }
const never: BackupTimes = { lastBackupAt: null, waitingSince: START, dismissedFor: null }

describe('backupStatus', () => {
  it('goes from a check mark to a warning after 7 days and to red after 30', () => {
    expect(backupStatus(backedUp, after(0))).toMatchObject({ level: 'ok', text: 'Backed up today' })
    expect(backupStatus(backedUp, after(6.9))).toMatchObject({ level: 'ok', text: 'Last backup 6d ago' })
    expect(backupStatus(backedUp, after(7))).toMatchObject({ level: 'warn', text: 'Last backup 7d ago' })
    expect(backupStatus(backedUp, after(29.9)).level).toBe('warn')
    expect(backupStatus(backedUp, after(30))).toMatchObject({ level: 'urgent', text: 'No backup for 30 days!' })
  })

  it('stays a normal warning once dismissed, however long it takes', () => {
    const dismissed = { ...backedUp, dismissedFor: backupStatus(backedUp, after(30)).since }
    expect(backupStatus(dismissed, after(30))).toMatchObject({ level: 'warn', text: 'Last backup 30d ago' })
    expect(backupStatus(dismissed, after(300)).level).toBe('warn')
  })

  it('turns red again 30 days after the next backup', () => {
    const next = '2026-03-01T12:00:00.000Z'
    const times = { ...backedUp, dismissedFor: START, lastBackupAt: next }
    expect(backupStatus(times, after(0, next)).level).toBe('ok')
    expect(backupStatus(times, after(30, next)).level).toBe('urgent')
  })

  it('without any backup, counts from when the app was first opened', () => {
    expect(backupStatus({ ...never, waitingSince: null }, after(0))).toMatchObject({ level: 'warn', text: 'Never backed up' })
    expect(backupStatus(never, after(29))).toMatchObject({ level: 'warn', text: 'Never backed up' })
    expect(backupStatus(never, after(30))).toMatchObject({ level: 'urgent', text: 'Never backed up!' })
    expect(backupStatus({ ...never, dismissedFor: START }, after(90)).level).toBe('warn')
    // The first backup after dismissing starts over.
    expect(backupStatus({ ...never, dismissedFor: START, lastBackupAt: '2026-02-05T00:00:00.000Z' }, after(70)).level).toBe('urgent')
  })
})
