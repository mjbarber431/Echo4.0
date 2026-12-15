import { useMemo } from 'react'
import { CheckCircle2, ClipboardList, ExternalLink, FileText, Loader2, Target, X } from 'lucide-react'
import { NOTE_TYPE_LABEL } from '@shared/types'
import { todayISO } from '@shared/compliance'
import { ehrForClient, usableEhrs } from '@shared/ehr'
import { notesToPlace } from '../lib/placeAll'
import { buildQueue, chartNotes, chartStatus, plansToChart } from '@shared/queue'
import { useStore } from '../store'
import { relativeDay } from '../lib/util'
import { TaskRow } from '../components/TaskRow'
import { Button, Kbd } from '../components/ui'
import { PlaceBatchCard } from '../components/PlaceBatchCard'

/**
 * Charting: getting notes into the EHR. Opens on the notes not yet there (drafts to review and finalized
 * notes not yet copied or placed). Starting goes into focused charting, the one place notes are charted:
 * one at a time with each note's EHR beside Echo, or all of them by the Navigator. Treatment plans Echo has freshly drafted or updated
 * and that aren't charted yet wait here too; otherwise plans are charted from the client's Plan tab.
 * Nothing here opens the EHRs by itself.
 */
export function ChartingView() {
  const store = useStore()
  const { notes, clients, jobs, settings, charting, navigate, startCharting, stopCharting, openEhrs, saveClient, placeBatch } = store
  const today = todayISO()
  const byId = useMemo(() => new Map(clients.map((c) => [c.id, c])), [clients])
  const q = useMemo(() => buildQueue(notes, clients, jobs, today), [notes, clients, jobs, today])
  // Notes still waiting their turn in a batch show in the batch, not twice.
  const inBatch = new Set(placeBatch && !placeBatch.done ? placeBatch.items.map((i) => i.noteId) : [])
  const list = chartNotes(q).filter((n) => !inBatch.has(n.id))
  const reviewCount = list.filter((n) => n.status === 'draft').length
  const writing = q.writing.length
  const ehrs = usableEhrs(settings.ehrs)
  const charted = charting ? notes.filter((n) => charting.includes(n.id)) : []
  const resume = charted.find((n) => chartStatus(n) !== 'done') ?? charted[0]
  const plans = plansToChart(clients)
  // Whether the Navigator can take them, once charting starts.
  const placeable = notesToPlace(list, byId, settings, jobs)

  return (
    <div className="page">
      <header className="page-head drag">
        <h1 className="page-title">Charting</h1>
        {(list.length > 0 || plans.length > 0) && <div className="chart-summary">
          {reviewCount > 0 && <span>{reviewCount} to review</span>}
          {list.length > reviewCount && <span>{list.length - reviewCount} to transfer</span>}
          {plans.length > 0 && <span>{plans.length} treatment {plans.length === 1 ? 'plan' : 'plans'}</span>}
        </div>}
        <div className="head-actions no-drag">
          {ehrs.length > 0 && (
            <Button size="sm" variant="ghost" icon={<ExternalLink size={14} />} onClick={() => void openEhrs()} title="⌥⌘E">
              Open EHRs
            </Button>
          )}
        </div>
      </header>
      <div className="home-body">
        {placeBatch ? (
          <PlaceBatchCard />
        ) : (
          <section className="chart-start-card">
            <div className="grow">
              <h2>{list.length ? `${list.length} note${list.length === 1 ? '' : 's'} to chart` : plans.length ? 'No pending notes' : 'Nothing to chart'}</h2>
              <p className="muted small">
                {list.length
                  ? `Start with the first note or select one below${ehrs.length && settings.ehrOpenOnChart !== false ? '. Echo opens its EHR alongside' : ''}.`
                  : writing
                    ? 'Notes still writing will be ready to chart when they’re done.'
                    : plans.length ? 'Choose a treatment plan below to chart it.' : 'No notes are waiting for review or transfer.'}
                {writing > 0 && list.length > 0 && ` ${writing} more writing.`}
                {placeable.length > 0 && ` The Navigator can chart ${placeable.length} for your signature.`}
              </p>
            </div>
            <div className="chart-start-actions">
              {charting ? (
                <div className="row gap">
                  <Button variant="ghost" onClick={stopCharting}>
                    Stop
                  </Button>
                  <Button variant="primary" icon={<ClipboardList size={15} />} onClick={() => navigate({ view: 'chart', id: resume?.id })}>
                    Resume charting
                  </Button>
                </div>
              ) : (
                (list.length > 0 || writing > 0) && (
                  <Button variant="primary" icon={<ClipboardList size={15} />} onClick={() => startCharting()} title="⇧⌘E">
                    Start charting
                  </Button>
                )
              )}
            </div>
          </section>
        )}

        {list.length > 0 && (
          <section className="today-section">
            <h2>Notes <span>{list.length}</span></h2>
            <div className="list-card">
              {list.map((n) => {
                const c = byId.get(n.clientId)!
                const draft = n.status === 'draft'
                return (
                  <TaskRow
                    key={n.id}
                    client={c}
                    onOpen={() => startCharting(n.id)}
                    title="Start charting here"
                    icon={draft ? <FileText size={16} className="accent" /> : <CheckCircle2 size={16} className="ok" />}
                    aside={<span className="muted small">{relativeDay(n.session.date, today)}</span>}
                  >
                    {NOTE_TYPE_LABEL[n.type]} <span className={draft ? 'chip chip-draft' : 'chip chip-warn'}>{draft ? 'To review' : 'To transfer'}</span>
                  </TaskRow>
                )
              })}
            </div>
          </section>
        )}
        {plans.length > 0 && (
          <section className="today-section">
            <h2>Treatment plans <span>{plans.length}</span></h2>
            <div className="list-card">
              {plans.map((c) => {
                const ehr = ehrForClient(c, settings.ehrs)
                return (
                  <TaskRow
                    key={c.id}
                    client={c}
                    onOpen={() => navigate({ view: 'chart-plan', clientId: c.id, from: 'charting' })}
                    title="Chart this plan"
                    icon={<Target size={16} className="accent" />}
                    aside={
                      <button
                        className="icon-btn"
                        title="Don’t chart this plan"
                        aria-label={`Don’t chart the plan for ${c.name}`}
                        onClick={() => saveClient({ ...c, planChartDue: false })}
                      >
                        <X size={14} />
                      </button>
                    }
                  >
                    Treatment plan · {ehr ? ehr.name : 'No EHR chosen'}
                  </TaskRow>
                )
              })}
            </div>
          </section>
        )}
        {writing > 0 && (
          <p className="muted small row gap">
            <Loader2 size={13} className="spin" /> {writing} note
            {writing === 1 ? '' : 's'} writing
          </p>
        )}
        {list.length > 0 && !charting && (
          <p className="muted small">
            <Kbd>⇧⌘E</Kbd> starts charting from anywhere.
          </p>
        )}
      </div>
    </div>
  )
}
