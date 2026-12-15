import { matchesName } from '../lib/util'
import { useEffect, useRef, useMemo, useState } from 'react'
import { Check, FilePen, ChevronRight, ListTodo, Plus, Search, X } from 'lucide-react'
import { todayISO } from '@shared/compliance'
import { useStore } from '../store'
import { Avatar } from './ui'
import { ActivityPanel } from './ActivityPanel'

/** The Clients tab's left column: every client, on every page in the tab, a click from their profile, with Activity at its foot. */
export function ClientList({ onNewClient }: { onNewClient(): void }) {
  const { clients, notes, jobs, planJobs, route, navigate, documents } = useStore()
  const [showDischarged, setShowDischarged] = useState(false)
  const today = todayISO()

  const drafts = useMemo(() => new Set(notes.filter((n) => n.status === 'draft').map((n) => n.clientId)), [notes])
  const seenToday = useMemo(() => new Set(notes.filter((n) => n.session.date === today).map((n) => n.clientId)), [notes, today])
  const writing = useMemo(
    () => new Set([...notes.filter((n) => jobs[n.id] && !jobs[n.id].error).map((n) => n.clientId), ...Object.keys(planJobs).filter((id) => !planJobs[id].error)]),
    [notes, jobs, planJobs]
  )

  const sorted = useMemo(() => [...clients].sort((a, b) => a.name.localeCompare(b.name)), [clients])
  const [query, setQuery] = useState('')
  const term = query.trim().toLowerCase()
  const matches = term ? sorted.filter((c) => matchesName(c.name, term)) : sorted
  const active = matches.filter((c) => c.status === 'active')
  const discharged = matches.filter((c) => c.status === 'discharged')

  const activeId =
    route.view === 'client'
      ? route.id
      : route.view === 'note'
        ? notes.find((n) => n.id === route.id)?.clientId
        : route.view === 'document'
          ? documents.find((d) => d.id === route.id)?.clientId
          : undefined

  const list = useRef<HTMLDivElement>(null)
  useEffect(() => {
    list.current?.querySelector('.active')?.scrollIntoView({ block: 'nearest' })
  }, [activeId, term])
  const item = (c: (typeof clients)[number]) => (
    <button key={c.id} className={`side-item ${activeId === c.id ? 'active' : ''}`} title={c.name} aria-current={activeId === c.id ? 'page' : undefined} onClick={() => navigate({ view: 'client', id: c.id })}>
      <Avatar id={c.id} name={c.name} size={28} />
      <span className="side-name">{c.name}</span>
      {writing.has(c.id) ? <span className="dot dot-writing" title="Writing" /> : drafts.has(c.id) ? <span className="client-state accent" title="Draft note"><FilePen size={13} aria-label="Draft note" /></span> : seenToday.has(c.id) ? <span className="client-state muted" title="Seen today"><Check size={14} aria-label="Seen today" /></span> : null}
    </button>
  )

  return (
    <aside className="sidebar">
      <button aria-current={route.view === 'clients' ? 'page' : undefined} className={`side-item queue-link ${route.view === 'clients' ? 'active' : ''}`} onClick={() => navigate({ view: 'clients' })}>
        <ListTodo size={17} /> Work queue
      </button>
      <div className="side-section">
        <span>Active clients · {active.length}</span>
        <button className="icon-btn" onClick={onNewClient} title="New client (⇧⌘N)" aria-label="New client">
          <Plus size={17} />
        </button>
      </div>
      <div className="side-search">
        <Search size={15} />
        <input aria-label="Filter clients" placeholder="Filter clients…" value={query} onChange={(e) => setQuery(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Escape') setQuery('')
            if (e.key === 'ArrowDown') {
              e.preventDefault()
              list.current?.querySelector<HTMLButtonElement>('.side-item')?.focus()
            }
            if (e.key === 'Enter' && matches.length === 1) navigate({ view: 'client', id: matches[0].id })
          }} />
        {query && <button className="icon-btn" aria-label="Clear filter" onClick={() => setQuery('')}><X size={14} /></button>}
      </div>
      <div className="side-list" ref={list} onKeyDown={(e) => {
        if (!['ArrowUp', 'ArrowDown'].includes(e.key)) return
        e.preventDefault()
        const buttons = [...e.currentTarget.querySelectorAll<HTMLButtonElement>('button:not(:disabled)')]
        const next = buttons.indexOf(e.target as HTMLButtonElement) + (e.key === 'ArrowDown' ? 1 : -1)
        if (next < 0) e.currentTarget.parentElement?.querySelector('input')?.focus()
        else buttons[next]?.focus()
      }}>
        {!matches.length && term && <p className="muted small center">No matching clients</p>}
        {active.length === 0 && !term && clients.length > 0 && (
          <button className="side-empty" onClick={onNewClient}>Add a client</button>
        )}
        {active.map(item)}
        {discharged.length > 0 && (
          <>
            <button className="side-section side-toggle" disabled={!!term} aria-expanded={!!term || showDischarged} onClick={() => setShowDischarged((v) => !v)}>
              <ChevronRight size={13} className={term || showDischarged ? 'rot' : ''} />
              <span>Discharged ({discharged.length})</span>
            </button>
            {(term || showDischarged) && discharged.map(item)}
          </>
        )}
      </div>
      {/* Here, Activity stays at the foot of the list whenever there's anything to show, clear of the dictation bar. */}
      <ActivityPanel />
    </aside>
  )
}
