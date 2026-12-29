import { describe, expect, it } from 'vitest'
import { keptSession, type Session } from './pullSessionState'

const session: Session = { runId: 'a', slots: [], added: 0, startedAt: '2026-01-01T00:00:00.000Z' }

describe('keptSession', () => {
  it('drops a session nothing was pulled in', () => {
    expect(keptSession(JSON.stringify({ ...session, logged: 0 }))).toBeNull()
  })
  it('keeps one with pulls, also with no batch open', () => {
    expect(keptSession(JSON.stringify({ ...session, logged: 1 }))?.runId).toBe('a')
  })
  it('keeps one from before this was counted', () => {
    expect(keptSession(JSON.stringify(session))?.runId).toBe('a')
  })
  it('copes with nothing saved, or something unreadable', () => {
    expect(keptSession(null)).toBeNull()
    expect(keptSession('{')).toBeNull()
  })
})
