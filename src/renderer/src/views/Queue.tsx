import { useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { InboxRow } from '../components/InboxRow'
import { CalendarClock, CheckCircle2, CircleAlert, FilePen, FileText, RotateCcw, Smartphone, Target } from 'lucide-react'
import type { Client, Note } from '@shared/types'
import { NOTE_TYPE_LABEL } from '@shared/types'
import { planReviewDue, todayISO } from '@shared/compliance'
import { noteToHtml, noteToText } from '@shared/format'
import { buildPlanQueue, buildQueue } from '@shared/queue'
import { relativeDay } from '../lib/util'
import { useStore } from '../store'
import { TaskRow } from '../components/TaskRow'
import { Button, CopyButton } from '../components/ui'

/**
 * The queue, the Clients tab's home: everything across all clients that still needs the clinician:
 * recordings from the iPhone, drafts to review, finalized notes not yet in the EHR, unwritten drafts
 * and plan reviews due. Notes being written show under Activity in the title bar.
 */
export interface QueuePosition {
  group: string | null
  scroll: number
}

export function QueueSections({ position }: { position: QueuePosition }) {
  const { clients, notes, inbox, jobs, unseen, planJobs, planDrafts, settings, navigate, saveNote, retryJob, retryPlan } = useStore()
  const today = todayISO()
  const byId = useMemo(() => new Map(clients.map((c) => [c.id, c])), [clients])
  const q = useMemo(() => buildQueue(notes, clients, jobs, today), [notes, clients, jobs, today])
  const p = useMemo(() => buildPlanQueue(clients, planJobs, planDrafts), [clients, planJobs, planDrafts])
  // A plan being drafted (or waiting for review) isn't also due for review.
  const reviews = clients.filter((c) => c.status === 'active' && planReviewDue(c, today) && !planJobs[c.id] && !planDrafts[c.id])
  const counts = {
    Recordings: inbox.length,
    Failed: q.failed.length + p.failed.length,
    Review: q.ready.length + p.ready.length,
    'Copy to EHR': q.uncopied.length,
    Drafts: q.unwritten.length,
    'Plans due': reviews.length
  }
  type Group = keyof typeof counts
  const groups = (Object.keys(counts) as Group[]).filter((key) => counts[key])
  const total = groups.reduce((sum, key) => sum + counts[key], 0)
  const [filter, setFilter] = useState<Group | null>(() => groups.find((key) => key === position.group) ?? null)
  const sections = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    const el = sections.current?.parentElement
    if (el) el.scrollTop = position.scroll
    return () => {
      position.scroll = el?.scrollTop ?? 0
    }
  }, [position])
  useLayoutEffect(() => { position.group = filter }, [position, filter])
  const chooseGroup = (key: Group | null) => {
    setFilter(key)
    const list = sections.current
    if (list && list.getBoundingClientRect().top < list.parentElement!.getBoundingClientRect().top) {
      list.scrollIntoView({ block: 'start' })
    }
  }
  // Completing the last task in a filtered group returns to the whole queue.
  if (filter && (!counts[filter] || groups.length < 2)) setFilter(null)
  const visible = (key: Group) => counts[key] > 0 && (!filter || filter === key)

  const open = (n: Note) => navigate({ view: 'note', id: n.id })
  const markCopied = (n: Note) => void saveNote({ ...n, copiedAt: new Date().toISOString() })
  const copy = (n: Note, c: Client) => <CopyButton text={() => noteToText(n, c, settings)} html={() => noteToHtml(n, c, settings)} onCopied={() => markCopied(n)} />
  const row = (n: Note, icon: ReactNode, text: ReactNode, aside?: ReactNode) => (
    <TaskRow key={n.id} client={byId.get(n.clientId)!} onOpen={() => open(n)} icon={icon} aside={aside}>{text}</TaskRow>
  )
  const planRow = (c: Client, icon: ReactNode, text: ReactNode, aside?: ReactNode) => (
    <TaskRow key={c.id} client={c} onOpen={() => navigate({ view: 'client', id: c.id, tab: 'plan' })} icon={icon} aside={aside}>{text}</TaskRow>
  )
  const section = (title: string, rows: ReactNode[]) => (
    <section className="today-section">
      <h2>{title} <span>{rows.length}</span></h2>
      <div className="list-card">{rows}</div>
    </section>
  )

  if (!total) {
    if (!clients.length) return null
    const writing = q.writing.length + p.writing.length
    return (
      <div className="queue-clear">
        <CheckCircle2 size={30} />
        <h2>{writing ? 'Echo is writing' : 'All caught up'}</h2>
        <p className="muted">{writing ? 'Your drafts will appear here when they’re ready.' : 'No open tasks in your queue.'}</p>
      </div>
    )
  }

  return (
    <div className="queue-sections" ref={sections}>
      <div className="queue-filters" role="group" aria-label="Filter tasks">
        <button aria-pressed={!filter} onClick={() => chooseGroup(null)}>All tasks <span>{total}</span></button>
        {groups.length > 1 && groups.map((key) => (
          <button key={key} aria-pressed={filter === key} onClick={() => chooseGroup(filter === key ? null : key)}>{key} <span>{counts[key]}</span></button>
        ))}
      </div>
      {visible('Recordings') && (
        <section className="today-section">
          <h2>
            <Smartphone size={13} /> From your iPhone <span>{inbox.length}</span>
          </h2>
          <div className="list-card">
            {[...inbox]
              .sort((a, b) => a.recordedAt.localeCompare(b.recordedAt))
              .map((m) => (
                <InboxRow key={m.id} memo={m} />
              ))}
          </div>
        </section>
      )}

      {visible('Failed') && section('Couldn’t write', [
        ...q.failed.map((n) =>
          row(
            n,
            <CircleAlert size={16} className="error" />,
            <>
              {NOTE_TYPE_LABEL[n.type]} <span className="muted">couldn’t be {jobs[n.id].kind === 'amend' ? 'revised' : 'written'}: {jobs[n.id].error}</span>
            </>,
            (jobs[n.id].kind === 'write' || jobs[n.id].followUp) && (
              <Button size="sm" variant="ghost" icon={<RotateCcw size={13} />} onClick={() => retryJob(n.id)}>
                Retry
              </Button>
            )
          )
        ),
        ...p.failed.map((c) =>
          planRow(
            c,
            <CircleAlert size={16} className="error" />,
            <>
              Treatment plan <span className="muted">couldn’t be {planJobs[c.id].updating ? 'updated' : 'drafted'}: {planJobs[c.id].error}</span>
            </>,
            planJobs[c.id].dictation !== undefined && (
              <Button size="sm" variant="ghost" icon={<RotateCcw size={13} />} onClick={() => retryPlan(c.id)}>
                Retry
              </Button>
            )
          )
        )
      ])}

      {visible('Review') && section('Ready for review', [
        ...q.ready.map((n) =>
          row(
            n,
            <FileText size={16} className="accent" />,
            <>
              {NOTE_TYPE_LABEL[n.type]} {unseen[n.id] && <span className="chip chip-draft">New</span>}{' '}
              {n.reviewItems.length > 0 && <span className="chip chip-warn">{n.reviewItems.length} to check</span>}
            </>,
            <span className="muted small">{relativeDay(n.session.date, today)}</span>
          )
        ),
        ...p.ready.map((c) =>
          planRow(
            c,
            <Target size={16} className="accent" />,
            <>
              Treatment plan {planDrafts[c.id].unseen && <span className="chip chip-draft">New</span>}{' '}
              {planDrafts[c.id].reviewItems.length > 0 && <span className="chip chip-warn">{planDrafts[c.id].reviewItems.length} to check</span>}
            </>
          )
        )
      ])}

      {visible('Copy to EHR') && section(
        'Copy to EHR',
        q.uncopied.map((n) => row(n, <CheckCircle2 size={16} className="warn" />, <>{NOTE_TYPE_LABEL[n.type]} <span className="muted">· {relativeDay(n.session.date, today)}</span></>, copy(n, byId.get(n.clientId)!)))
      )}

      {visible('Drafts') && section(
        'Drafts',
        q.unwritten.map((n) =>
          row(
            n,
            <FilePen size={16} className="accent" />,
            <>
              {NOTE_TYPE_LABEL[n.type]} <span className="muted">{n.dictation.trim() ? '· Dictated' : '· Not started'}</span>
            </>,
            <span className="muted small">{relativeDay(n.session.date, today)}</span>
          )
        )
      )}

      {visible('Plans due') && section(
        'Plan reviews due',
        reviews.map((c) => planRow(c, <CalendarClock size={16} className="warn" />, 'Treatment plan review'))
      )}
    </div>
  )
}
