import { Popup } from '../components/Popup'
import { useMemo, useState } from 'react'
import { Archive, Search, X, FolderOpen, Notebook, Sparkles, Target, ChevronRight, ClipboardList, FileText, LogOut, Mail, MoreHorizontal, NotebookPen, Pencil, Plus, RotateCcw, Trash2, UserRoundCheck } from 'lucide-react'
import type { Client, Note, NoteType } from '@shared/types'
import { NOTE_TYPE_LABEL } from '@shared/types'
import { formatDateUS, noteSortKey, planReviewDue, todayISO } from '@shared/compliance'
import { noteToHtml, noteToText } from '@shared/format'
import { openLoopCount } from '@shared/scratch'
import { relativeDay } from '../lib/util'
import { useStore, type ClientTab } from '../store'
import { ClientModal } from '../components/ClientModal'
import { AskClaude } from '../components/AskClaude'
import { LetterModal } from '../components/LetterModal'
import { Scratchpad } from '../components/Scratchpad'
import { Avatar, Button, CopyButton, Empty } from '../components/ui'
import { PlanTab } from './PlanTab'
import { DocumentsTab } from '../components/Documents'

export function ClientView({ clientId, tab = 'notes' }: { clientId: string; tab?: ClientTab }) {
  const { clients, notes, documents, navigate, createNote, saveClient, deleteClient, toast } = useStore()
  const client = clients.find((c) => c.id === clientId)
  const [editing, setEditing] = useState(false)
  const [menu, setMenu] = useState(false)
  const [letter, setLetter] = useState(false)

  const clientNotes = useMemo(
    () => notes.filter((n) => n.clientId === clientId).sort((a, b) => noteSortKey(b).localeCompare(noteSortKey(a))),
    [notes, clientId]
  )

  if (!client) return null

  const hasIntake = clientNotes.some((n) => n.type === 'intake')
  const hasPlan = (client.plan?.goals.length ?? 0) > 0
  const draft = clientNotes.find((n) => n.status === 'draft')
  const reviewDue = planReviewDue(client, todayISO())

  const start = (type: NoteType) => {
    setMenu(false)
    const note = createNote(client.id, type)
    navigate({ view: 'note', id: note.id })
  }

  const primary: NoteType = !hasIntake && !hasPlan ? 'intake' : 'progress'

  return (
    <div className="page">
      <header className="page-head drag client-head">
        <Avatar id={client.id} name={client.name} size={44} />
        <div className="client-title">
          <h1>
            {client.name}
            {client.pronouns && <span className="pronouns">{client.pronouns}</span>}
            {client.status === 'discharged' && <span className="chip chip-muted">Discharged</span>}
          </h1>
          <div className="dx-line">
            {client.diagnoses.length ? (
              client.diagnoses.map((d) => (
                <span key={d.code} className="chip chip-dx" title={d.description}>
                  <b>{d.code}</b> {d.description}
                </span>
              ))
            ) : (
              <button className="link no-drag" onClick={() => setEditing(true)}>
                Add diagnosis
              </button>
            )}
          </div>
        </div>
        <div className="head-actions no-drag">
          {client.status === 'active' ? (
            <Button variant="primary" icon={<NotebookPen size={15} />} onClick={() => (draft ? navigate({ view: 'note', id: draft.id }) : start(primary))}>
              {draft ? (draft.sections.length ? 'Review draft' : 'Resume draft') : primary === 'intake' ? 'Start intake' : 'New progress note'}
            </Button>
          ) : (
            <Button
              icon={<RotateCcw size={14} />}
              onClick={() => {
                saveClient({ ...client, status: 'active' })
                toast('Client reactivated')
              }}
            >
              Reactivate
            </Button>
          )}
          <div className="menu-wrap">
            <button className="icon-btn lg" onClick={() => setMenu((v) => !v)} aria-label="More client actions" aria-expanded={menu} title="Notes, letters and client details">
              <MoreHorizontal size={18} />
            </button>
            {menu && (
              <Popup className="menu" onDismiss={() => setMenu(false)}>
                <button onClick={() => start('progress')}>
                  <FileText size={14} /> New progress note
                </button>
                <button onClick={() => start('intake')}>
                  <UserRoundCheck size={14} /> New intake (90791)
                </button>
                <button onClick={() => start('termination')}>
                  <LogOut size={14} /> Discharge summary
                </button>
                <button onClick={() => (setMenu(false), setLetter(true))}>
                  <Mail size={14} /> Letter on letterhead…
                </button>
                <hr />
                <button onClick={() => (setMenu(false), setEditing(true))}>
                  <Pencil size={14} /> Edit client
                </button>
                {client.status === 'active' && (
                  <button onClick={() => (setMenu(false), saveClient({ ...client, status: 'discharged' }), toast('Moved to discharged'))}>
                    <Archive size={14} /> Mark discharged
                  </button>
                )}
                <button
                  className="danger"
                  onClick={() => {
                    setMenu(false)
                    if (window.confirm(`Permanently delete ${client.name} and all of their notes? This cannot be undone.`)) {
                      deleteClient(client.id)
                      navigate({ view: 'clients' })
                    }
                  }}
                >
                  <Trash2 size={14} /> Delete client
                </button>
              </Popup>
            )}
          </div>
        </div>
      </header>

      <nav className="tabs client-tabs" aria-label="Client">
        {(
          [
            ['notes', 'Notes', FileText, clientNotes.length],
            ['plan', 'Treatment plan', Target, reviewDue ? '!' : null],
            ['documents', 'Documents', FolderOpen, documents.filter((d) => d.clientId === client.id && d.status === 'todo').length],
            ['scratchpad', 'Scratchpad', Notebook, openLoopCount(client.scratchpad)],
            ['ask', 'Ask Claude', Sparkles, null]
          ] as const
        ).map(([key, label, Icon, badge]) => (
          <button
            key={key}
            aria-current={tab === key ? 'page' : undefined}
            className={tab === key ? 'on' : ''}
            onClick={() => navigate({ view: 'client', id: client.id, tab: key })}
            title={key === 'scratchpad' ? (badge ? `${badge} open ${badge === 1 ? 'loop' : 'loops'} · ⇧⌘P` : '⇧⌘P') : key === 'ask' ? '⇧⌘A' : badge === '!' ? 'Treatment plan review due' : undefined}
          >
            <Icon size={15} /> {label}
            {badge === '!' ? <span className="tab-dot" aria-label="Review due" /> : badge !== null && badge !== 0 && <span className="tab-badge">{badge}</span>}
          </button>
        ))}
      </nav>

      <div className="page-body">
        <div key={tab} className={tab === 'scratchpad' ? 'tab-content scratch-tab' : tab === 'ask' ? 'tab-content ask-tab' : 'tab-content'}>
          {tab === 'notes' && <NotesTab client={client} notes={clientNotes} onStart={start} />}
          {tab === 'plan' && <PlanTab client={client} />}
          {tab === 'documents' && <DocumentsTab client={client} />}
          {tab === 'scratchpad' && <Scratchpad client={client} />}
          {tab === 'ask' && <AskClaude client={client} />}
        </div>
      </div>

      {editing && <ClientModal client={client} onClose={() => setEditing(false)} />}
      {letter && <LetterModal client={client} onClose={() => setLetter(false)} />}
    </div>
  )
}

function NotesTab({ client, notes, onStart }: { client: Client; notes: Note[]; onStart(type: NoteType): void }) {
  const { navigate, settings, saveNote, jobs, unseen } = useStore()
  const [query, setQuery] = useState('')
  const [status, setStatus] = useState<'all' | Note['status']>('all')
  const term = query.trim().toLowerCase()
  const datedNotes = useMemo(() => {
    const format = new Intl.DateTimeFormat(undefined, { month: 'long', year: 'numeric' })
    return notes.map((note) => {
      const date = new Date(`${note.session.date.slice(0, 10)}T12:00:00`)
      return { note, month: Number.isNaN(date.getTime()) ? 'Undated' : format.format(date) }
    })
  }, [notes])
  // A draft's chip follows what Echo is doing with it in the background.
  const draftChip = (n: Note) => {
    const job = jobs[n.id]
    if (job?.error) return <span className="chip chip-error">Couldn’t write</span>
    if (job) return <span className="chip chip-draft"><span className="activity-orb" aria-hidden /> {job.stage === 'transcribing' ? 'Transcribing…' : job.kind === 'amend' ? 'Applying follow-up…' : 'Writing…'}</span>
    if (unseen[n.id]) return <span className="chip chip-draft">Ready · New</span>
    return <span className="chip chip-draft">Draft</span>
  }
  const today = todayISO()
  if (notes.length === 0) {
    return (
      <Empty icon={<ClipboardList size={26} />} title="No notes yet">
        <p>Start with an intake, or a progress note if you’re already seeing this client.</p>
        <div className="row gap">
          <Button variant="primary" icon={<Plus size={14} />} onClick={() => onStart('intake')}>
            Intake (90791)
          </Button>
          <Button onClick={() => onStart('progress')}>Progress note</Button>
        </div>
      </Empty>
    )
  }
  // Notes arrive newest first; group consecutive ones by session month so a long history scans easily.
  const groups: { month: string; notes: Note[] }[] = []
  for (const { note: n, month } of datedNotes) {
    if (status !== 'all' && status !== n.status) continue
    if (term) {
      const matches = (value: string) => value.toLowerCase().includes(term)
      const metadata = [month, n.session.date, formatDateUS(n.session.date), n.session.cpt, NOTE_TYPE_LABEL[n.type]]
      if (!metadata.some(matches) && !(n.sections.length ? n.sections.some((s) => matches(s.body)) : matches(n.dictation))) continue
    }
    const last = groups[groups.length - 1]
    if (last?.month === month) last.notes.push(n)
    else groups.push({ month, notes: [n] })
  }
  return (
    <div className="note-list">
      <div className="history-tools">
        <div className="lib-search">
          <Search size={15} />
          <input aria-label="Search notes" value={query} onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => e.key === 'Escape' && setQuery('')} placeholder="Search notes by text, date or code…" />
          {query && <button className="icon-btn" aria-label="Clear note search" onClick={() => setQuery('')}><X size={14} /></button>}
        </div>
        <select value={status} onChange={(e) => setStatus(e.target.value as typeof status)} aria-label="Note status">
          <option value="all">All notes</option>
          <option value="draft">Drafts</option>
          <option value="final">Finalized</option>
        </select>
      </div>
      {!groups.length && (
        <Empty icon={<Search size={24} />} title="No matching notes">
          <button className="link" onClick={() => { setQuery(''); setStatus('all') }}>Clear filters</button>
        </Empty>
      )}
      {groups.map((g) => (
        <section key={g.month} className="note-group">
          <h4 className="note-group-head">
            {g.month}
            <span>{g.notes.length}</span>
          </h4>
          <div className="note-group-rows">
            {g.notes.map((n) => {
              const body = n.sections.find((s) => term && s.body.toLowerCase().includes(term))?.body ?? n.sections[0]?.body ?? n.dictation
              const match = body.toLowerCase().indexOf(term)
              const preview = match > 45 ? '…' + body.slice(match - 32) : body
              return (
                <div key={n.id} className="note-row" onKeyDown={(e) => {
                  if (e.target === e.currentTarget && ['Enter', ' '].includes(e.key)) {
                    e.preventDefault()
                    navigate({ view: 'note', id: n.id })
                  }
                }} onClick={() => navigate({ view: 'note', id: n.id })} role="button" tabIndex={0}>
                  <div className="note-date">{relativeDay(n.session.date, today)}</div>
                  <div className="note-info">
                    <div className="note-title">
                      {NOTE_TYPE_LABEL[n.type]}
                      {n.session.cpt !== 'none' && <span className="note-cpt">{n.session.cpt}</span>}
                      {n.status === 'draft' ? draftChip(n) : !n.copiedAt ? <span className="chip chip-warn">Not copied</span> : null}
                    </div>
                    <p className="note-preview">{jobs[n.id] && !jobs[n.id].error && !n.sections.length ? 'Echo is writing this note. Start your next one whenever you’re ready.' : preview || 'Empty draft'}</p>
                  </div>
                  {n.sections.length > 0 && (
                    <div className="note-actions" onClick={(e) => e.stopPropagation()}>
                      <CopyButton
                        text={() => noteToText(n, client, settings)}
                        html={() => noteToHtml(n, client, settings)}
                        onCopied={() => void saveNote({ ...n, copiedAt: new Date().toISOString() })}
                      />
                    </div>
                  )}
                  <ChevronRight size={16} className="note-chevron" />
                </div>
              )
            })}
          </div>
        </section>
      ))}
    </div>
  )
}
