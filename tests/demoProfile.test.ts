import { expect, it } from 'vitest'
import { demoProfile } from '../src/main/demoProfile'
import { planReviewDue, todayISO } from '../src/shared/compliance'
import { buildQueue, chartNotes, plansToChart } from '../src/shared/queue'
import { nextNoteType } from '../src/shared/mobile'

it('seeds a busy fictional queue with new, resumable and reviewable notes', () => {
  const now = new Date(2026, 11, 15, 12)
  const { clients, notes, inbox } = demoProfile(now)
  const ids = new Set(clients.map((c) => c.id))
  expect(ids.size).toBe(40)
  expect(clients.filter((c) => c.status === 'active')).toHaveLength(36)
  expect(new Set(notes.map((n) => n.id)).size).toBe(notes.length)
  expect(notes.every((n) => ids.has(n.clientId))).toBe(true)
  expect(clients.some((c) => nextNoteType(c, notes) === 'intake')).toBe(true)
  const today = todayISO(now)
  const queue = buildQueue(notes, clients, {}, today)
  expect(queue.ready).toHaveLength(8)
  expect(queue.uncopied).toHaveLength(8)
  expect(queue.unwritten).toHaveLength(11)
  expect(queue.unwritten.some((n) => !n.dictation)).toBe(true)
  expect(queue.unwritten.some((n) => !!n.dictation)).toBe(true)
  expect(inbox).toHaveLength(5)
  expect(clients.filter((c) => c.status === 'active' && planReviewDue(c, today))).toHaveLength(6)
  expect(chartNotes(queue).length + plansToChart(clients).length).toBe(19)
})
