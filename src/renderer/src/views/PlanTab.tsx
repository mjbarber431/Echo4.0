import { useEffect, useRef, useState } from 'react'
import { AlertTriangle, CalendarCheck, Check, CircleAlert, FileDown, FolderInput, History, MousePointerClick, Pencil, Plus, RotateCcw, Sparkles, Target, Trash2, Wand2, X } from 'lucide-react'
import { ehrForClient } from '@shared/ehr'
import type { Client, Goal, GoalStatus, TreatmentPlan } from '@shared/types'
import { GOAL_STATUS_LABEL } from '@shared/types'
import { formatDateUS, nextReviewDate, planReviewDue, todayISO } from '@shared/compliance'
import { goalToText, planToText, textToHtml } from '@shared/format'
import { emptyPlan, newGoal } from '@shared/finalize'
import { api, errorMessage, nowISO, uid } from '../lib/util'
import { useStore } from '../store'
import { DictationSurface, useTranscript } from '../components/Dictation'
import { AutoTextarea, Button, CopyButton, Empty, Field } from '../components/ui'

const STATUSES = Object.keys(GOAL_STATUS_LABEL) as GoalStatus[]

export function PlanTab({ client }: { client: Client }) {
  const { saveClient, settings, toast, planJobs, planDrafts, markPlanSeen, addDocuments, navigate } = useStore()
  const [drafting, setDrafting] = useState(false)
  const [showHistory, setShowHistory] = useState(false)
  const plan = client.plan
  const today = todayISO()
  const job = planJobs[client.id]
  const busy = !!job && !job.error
  const ehr = ehrForClient(client, settings.ehrs)

  useEffect(() => markPlanSeen(client.id), [markPlanSeen, client.id, planDrafts[client.id]])

  const savePlan = (next: TreatmentPlan, reason?: string) => {
    const history = reason && plan ? [{ savedAt: nowISO(), reason, plan }, ...client.planHistory].slice(0, 50) : client.planHistory
    saveClient({ ...client, plan: { ...next, updatedAt: nowISO() }, planHistory: history })
  }

  const updateGoal = (goal: Goal) => plan && savePlan({ ...plan, goals: plan.goals.map((g) => (g.id === goal.id ? { ...goal, updatedAt: nowISO() } : g)) })

  if (!plan || plan.goals.length === 0) {
    return job ? (
      <PlanJobCard client={client} />
    ) : drafting ? (
      <AiPlanPanel client={client} onClose={() => setDrafting(false)} />
    ) : (
      <Empty icon={<Target size={26} />} title="No treatment plan yet">
        <p>Plans are drafted automatically from an intake note. For an existing client, dictate a quick summary or let Echo work from their notes, and it drafts SMART goals.</p>
        <div className="row gap">
          <Button variant="primary" icon={<Wand2 size={14} />} onClick={() => setDrafting(true)}>
            Draft with AI
          </Button>
          <Button
            icon={<Plus size={14} />}
            onClick={() => {
              const now = nowISO()
              const base = emptyPlan(now)
              savePlan({
                ...base,
                goals: [newGoal(uid, now, { problem: '', goal: 'New goal', objectives: [''], interventions: '' })],
                reviewDate: nextReviewDate(today, settings.planReviewDays),
                lastReviewed: today
              })
            }}
          >
            Write it myself
          </Button>
        </div>
      </Empty>
    )
  }

  const due = planReviewDue(client, today)

  return (
    <div className="plan">
      <div className="plan-bar">
        <div className="plan-bar-group">
          <div className={`review-pill ${due ? 'due' : ''}`}>
            <CalendarCheck size={14} />
            {plan.reviewDate ? `${due ? 'Review was due' : 'Next review'} ${formatDateUS(plan.reviewDate)}` : 'No review date'}
          </div>
          <Button
            size="sm"
            variant={due ? 'primary' : 'secondary'}
            icon={<Check size={13} />}
            onClick={() => {
              savePlan({ ...plan, lastReviewed: today, reviewDate: nextReviewDate(today, settings.planReviewDays) }, 'Plan reviewed')
              toast(`Plan marked reviewed. Next review ${formatDateUS(nextReviewDate(today, settings.planReviewDays))}.`, 'success')
            }}
          >
            Mark reviewed
          </Button>
        </div>
        <div className="plan-bar-group">
          {ehr && (
            <Button
              size="sm"
              variant="ghost"
              icon={<MousePointerClick size={13} />}
              disabled={busy}
              title={
                settings.placeWithClaude
                  ? `The Navigator starts a new plan in ${ehr.name} and fills it in from this one. Existing plans there are left alone.`
                  : `Chart this plan into ${ehr.name}. Turn on the EHR Navigator in Settings to have Claude fill it in.`
              }
              onClick={() => navigate({ view: 'chart-plan', clientId: client.id, from: 'client' })}
            >
              Chart in {ehr.name}
            </Button>
          )}
          <Button size="sm" variant="ghost" icon={<Sparkles size={13} />} disabled={busy} onClick={() => setDrafting(true)}>
            Update with AI
          </Button>
          {client.planHistory.length > 0 && (
            <Button size="sm" variant="ghost" icon={<History size={13} />} onClick={() => setShowHistory((v) => !v)}>
              History
            </Button>
          )}
          <Button
            size="sm"
            variant="ghost"
            icon={<FileDown size={13} />}
            onClick={async () => {
              try {
                const path = await api().savePlanPdf(client.id)
                if (path) toast(`Saved ${path.split('/').pop()}`, 'success')
              } catch (err) {
                toast(errorMessage(err), 'error')
              }
            }}
          >
            Save PDF
          </Button>
          <Button
            size="sm"
            variant="ghost"
            icon={<FolderInput size={13} />}
            title="Keep a PDF of the plan as it stands today in the client’s documents"
            onClick={async () => {
              try {
                const doc = await api().savePlanToDocuments(client.id)
                addDocuments([doc])
                toast('Plan saved to documents', 'success', { label: 'Open', run: () => navigate({ view: 'document', id: doc.id }) })
              } catch (err) {
                toast(errorMessage(err), 'error')
              }
            }}
          >
            Save to documents
          </Button>
          <CopyButton size="sm" variant="ghost" label="Copy plan" text={planToText(plan, client, settings)} html={textToHtml(planToText(plan, client, settings))} />
        </div>
      </div>

      {job ? <PlanJobCard client={client} /> : drafting && <AiPlanPanel client={client} onClose={() => setDrafting(false)} />}

      {!job && <PlanReviewCard client={client} />}

      {showHistory && (
        <div className="card history">
          <h4>Previous versions</h4>
          {client.planHistory.map((h, i) => (
            <div key={i} className="history-row">
              <span>
                {new Date(h.savedAt).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' })} · <span className="muted">{h.reason}</span> · {h.plan.goals.length} goals
              </span>
              <Button
                size="sm"
                variant="ghost"
                onClick={() => {
                  if (window.confirm('Restore this version? The current plan is saved to history first.')) {
                    savePlan(h.plan, 'Before restoring an older version')
                    setShowHistory(false)
                  }
                }}
              >
                Restore
              </Button>
            </div>
          ))}
        </div>
      )}

      {plan.goals.length > 2 && <div className="goal-jump">
        <label>Jump to goal
          <select value="" onChange={(e) => {
            const goal = e.currentTarget.closest('.plan')?.querySelectorAll<HTMLElement>('.goal-card')[Number(e.target.value)]
            goal?.scrollIntoView({ block: 'start' })
          }}>
            <option value="" disabled>{plan.goals.length} goals</option>
            {plan.goals.map((g, i) => <option key={g.id} value={i}>{i + 1} · {g.goal}</option>)}
          </select>
        </label>
      </div>}
      <div className="goals">
        {plan.goals.map((g, i) => (
          <GoalCard
            key={g.id}
            goal={g}
            index={i}
            onChange={updateGoal}
            onDelete={() => window.confirm('Remove this goal from the plan?') && savePlan({ ...plan, goals: plan.goals.filter((x) => x.id !== g.id) }, `Removed goal ${i + 1}`)}
          />
        ))}
        <button
          className="add-goal"
          onClick={() => savePlan({ ...plan, goals: [...plan.goals, newGoal(uid, nowISO(), { problem: '', goal: 'New goal', objectives: [''], interventions: '' })] })}
        >
          <Plus size={14} /> Add goal
        </button>
      </div>

      <h4 className="plan-section-head">Plan details</h4>
      <div className="card plan-meta">
        <PlanMetaField label="Frequency" value={plan.frequency} onSave={(frequency) => savePlan({ ...plan, frequency })} />
        <PlanMetaField label="Modalities" value={plan.modalities} onSave={(modalities) => savePlan({ ...plan, modalities })} />
        <PlanMetaField label="Discharge criteria" value={plan.dischargeCriteria} onSave={(dischargeCriteria) => savePlan({ ...plan, dischargeCriteria })} />
        <label className="meta-field">
          <span>Next review</span>
          <input type="date" value={plan.reviewDate ?? ''} onChange={(e) => savePlan({ ...plan, reviewDate: e.target.value || null })} />
        </label>
      </div>
    </div>
  )
}

function PlanMetaField({ label, value, onSave }: { label: string; value: string; onSave(v: string): void }) {
  const [text, setText] = useState(value)
  return (
    <div className="meta-field copyable">
      <div className="meta-head">
        <span>{label}</span>
        {text.trim() && <PlanCopy text={text.trim()} title={`Copy ${label.toLowerCase()}`} />}
      </div>
      <AutoTextarea aria-label={label} value={text} minRows={1} onChange={(e) => setText(e.target.value)} onBlur={() => text !== value && onSave(text)} />
    </div>
  )
}

/** A quiet icon-only copy button that shows when its `.copyable` parent is hovered. */
function PlanCopy({ text, title }: { text: string; title: string }) {
  return <CopyButton className="plan-copy" label="" title={title} text={text} html={textToHtml(text)} />
}

function GoalCard({ goal, index, onChange, onDelete }: { goal: Goal; index: number; onChange(g: Goal): void; onDelete(): void }) {
  const { settings } = useStore()
  const [editing, setEditing] = useState(goal.goal === 'New goal')
  const [draft, setDraft] = useState(goal)

  if (editing) {
    return (
      <div className="card goal-card editing">
        <div className="goal-head">
          <span className="goal-num">Goal {index + 1}</span>
        </div>
        <div className="form">
          <Field label="Problem">
            <AutoTextarea value={draft.problem} minRows={1} onChange={(e) => setDraft({ ...draft, problem: e.target.value })} placeholder="Clinical problem tied to the diagnosis and functional impairment" />
          </Field>
          <Field label="Goal">
            <AutoTextarea value={draft.goal === 'New goal' ? '' : draft.goal} minRows={1} onChange={(e) => setDraft({ ...draft, goal: e.target.value })} placeholder="Client-centered long-term goal" autoFocus />
          </Field>
          <Field label="Measurable objectives">
            {draft.objectives.map((o, j) => (
              <div key={o.id} className="objective-edit">
                <span className="obj-label">
                  {index + 1}
                  {String.fromCharCode(97 + j)}
                </span>
                <input
                  value={o.text}
                  placeholder="e.g. Reduce panic attacks from 4/week to ≤1/week"
                  onChange={(e) => setDraft({ ...draft, objectives: draft.objectives.map((x) => (x.id === o.id ? { ...x, text: e.target.value } : x)) })}
                />
                <button className="icon-btn" onClick={() => setDraft({ ...draft, objectives: draft.objectives.filter((x) => x.id !== o.id) })} aria-label="Remove objective">
                  <X size={13} />
                </button>
              </div>
            ))}
            <button className="link" onClick={() => setDraft({ ...draft, objectives: [...draft.objectives, { id: uid(), text: '', status: 'not_started' }] })}>
              + Add objective
            </button>
          </Field>
          <Field label="Interventions">
            <AutoTextarea value={draft.interventions} minRows={1} onChange={(e) => setDraft({ ...draft, interventions: e.target.value })} placeholder="e.g. CBT cognitive restructuring, exposure, DBT distress tolerance" />
          </Field>
          <Field label="Target date (optional)">
            <input type="date" value={draft.targetDate ?? ''} onChange={(e) => setDraft({ ...draft, targetDate: e.target.value || null })} />
          </Field>
        </div>
        <div className="row gap end">
          <Button variant="ghost" icon={<Trash2 size={13} />} onClick={onDelete}>
            Remove
          </Button>
          <div className="spacer" />
          <Button variant="ghost" onClick={() => (setDraft(goal), setEditing(false))}>
            Cancel
          </Button>
          <Button
            variant="primary"
            onClick={() => {
              onChange({ ...draft, goal: draft.goal.trim() || 'Untitled goal', objectives: draft.objectives.filter((o) => o.text.trim()) })
              setEditing(false)
            }}
          >
            Save goal
          </Button>
        </div>
      </div>
    )
  }

  return (
    <div className={`card goal-card status-${goal.status}`}>
      <div className="goal-head">
        <span className="goal-num">Goal {index + 1}</span>
        <select aria-label={`Goal ${index + 1} status`} className={`status-select s-${goal.status}`} value={goal.status} onChange={(e) => onChange({ ...goal, status: e.target.value as GoalStatus })}>
          {STATUSES.map((s) => (
            <option key={s} value={s}>
              {GOAL_STATUS_LABEL[s]}
            </option>
          ))}
        </select>
        <div className="spacer" />
        <PlanCopy text={goalToText(goal, index, settings)} title={`Copy all of goal ${index + 1}`} />
        <button className="icon-btn" onClick={() => (setDraft(goal), setEditing(true))} aria-label={`Edit goal ${index + 1}`}>
          <Pencil size={14} />
        </button>
      </div>
      <div className="copyable copy-line">
        <h4 className="goal-text">{goal.goal}</h4>
        <PlanCopy text={goal.goal} title="Copy goal" />
      </div>
      {goal.problem && (
        <div className="copyable copy-line">
          <p className="goal-problem">{goal.problem}</p>
          <PlanCopy text={goal.problem} title="Copy problem" />
        </div>
      )}
      <ul className="objectives">
        {goal.objectives.map((o, j) => (
          <li key={o.id} className="copyable">
            <span className="obj-label">
              {index + 1}
              {String.fromCharCode(97 + j)}
            </span>
            <span className="obj-text">{o.text}</span>
            <PlanCopy text={o.text} title={`Copy objective ${index + 1}${String.fromCharCode(97 + j)}`} />
            <select
              className={`status-select mini s-${o.status}`}
              value={o.status}
              onChange={(e) => onChange({ ...goal, objectives: goal.objectives.map((x) => (x.id === o.id ? { ...x, status: e.target.value as GoalStatus } : x)) })}
            >
              {STATUSES.map((s) => (
                <option key={s} value={s}>
                  {GOAL_STATUS_LABEL[s]}
                </option>
              ))}
            </select>
          </li>
        ))}
      </ul>
      {(goal.interventions || goal.progress || goal.targetDate) && (
        <div className="goal-foot">
          {goal.interventions && (
            <div className="goal-meta copyable">
              <b>
                Interventions <PlanCopy text={goal.interventions} title="Copy interventions" />
              </b>
              {goal.interventions}
            </div>
          )}
          {goal.progress && (
            <div className="goal-meta copyable">
              <b>
                Latest progress <PlanCopy text={goal.progress} title="Copy progress" />
              </b>
              {goal.progress}
            </div>
          )}
          {goal.targetDate && (
            <div className="goal-meta">
              <b>Target date</b> {formatDateUS(goal.targetDate)}
            </div>
          )}
        </div>
      )}
    </div>
  )
}

/** A plan being drafted in the background, or one that couldn't be. */
function PlanJobCard({ client }: { client: Client }) {
  const { planJobs, retryPlan, dismissPlanJob } = useStore()
  const job = planJobs[client.id]
  if (!job) return null
  if (job.error)
    return (
      <div className="card review-inline">
        <p>
          <CircleAlert size={14} className="error" /> Couldn’t {job.updating ? 'update' : 'draft'} the treatment plan: {job.error}
        </p>
        <div className="row gap">
          {job.dictation !== undefined && (
            <Button size="sm" variant="primary" icon={<RotateCcw size={13} />} onClick={() => retryPlan(client.id)}>
              Try again
            </Button>
          )}
          <Button size="sm" onClick={() => dismissPlanJob(client.id)}>
            Dismiss
          </Button>
        </div>
      </div>
    )
  return (
    <div className="card review-inline">
      <p>
        <span className="activity-orb" aria-hidden /> {job.stage === 'transcribing' ? 'Transcribing…' : job.updating ? 'Echo is updating the treatment plan…' : 'Echo is drafting the treatment plan…'}
      </p>
      <p className="muted">You don’t need to wait here. It shows in Activity, and lands in the Queue for review when it’s done.</p>
    </div>
  )
}

/** A plan Echo drafted, waiting for the clinician to look it over. */
function PlanReviewCard({ client }: { client: Client }) {
  const { planDrafts, clearPlanDraft } = useStore()
  const draft = planDrafts[client.id]
  if (!draft) return null
  return (
    <div className="card review-inline">
      <p>
        <AlertTriangle size={14} className="warn" /> {draft.reviewItems.length ? `Please review the ${draft.updated ? 'updated' : 'drafted'} plan:` : `Echo ${draft.updated ? 'updated' : 'drafted'} this plan. Look it over before you use it.`}
      </p>
      {draft.reviewItems.length > 0 && (
        <ul>
          {draft.reviewItems.map((r, i) => (
            <li key={i}>{r}</li>
          ))}
        </ul>
      )}
      <Button size="sm" onClick={() => clearPlanDraft(client.id)}>
        Done
      </Button>
    </div>
  )
}

function AiPlanPanel({ client, onClose }: { client: Client; onClose(): void }) {
  const { notes, draftPlan } = useStore()
  const [text, setTextState] = useState('')
  const textRef = useRef('')
  const setText = (next: string) => {
    textRef.current = next
    setTextState(next)
  }
  const transcript = useTranscript(text, setText)
  const live = transcript.state !== 'idle' || transcript.pending > 0
  const existing = (client.plan?.goals.length ?? 0) > 0
  // With no dictation, the plan is deduced from the finalized notes.
  const hasNotes = notes.some((n) => n.clientId === client.id && n.status === 'final')
  const fromRecord = !text.trim() && !live

  // Stop the mic if it's on and hand off: Echo finishes the transcript and drafts the plan in the background.
  const run = () => {
    draftPlan(client.id, live ? transcript.finish().then(() => textRef.current) : text)
    onClose()
  }

  return (
    <section className="card ai-plan">
      <div className="card-head">
        <h3>
          <Sparkles size={16} /> {existing ? 'Update the plan' : 'Draft a treatment plan'}
        </h3>
        <button className="icon-btn" onClick={onClose} aria-label="Close">
          <X size={15} />
        </button>
      </div>
      <DictationSurface
        compact
        controller={transcript}
        value={text}
        onChange={setText}
        placeholder={
          existing
            ? hasNotes
              ? 'Optional: what’s changed? e.g. “Goal 1 is met, panic attacks are rare now. Add a goal around assertiveness with their partner.” Leave blank and Echo works it out from the notes since the last plan review.'
              : 'What’s changed? e.g. “Goal 1 is met, panic attacks are rare now. Add a goal around assertiveness with their partner, and move to every other week.”'
            : hasNotes
              ? 'Optional: background, presenting concerns, and the goals you have in mind. Leave blank and Echo drafts the plan from this client’s notes.'
              : 'Background, presenting concerns, what you’ve been working on, and the goals you have in mind. A minute or two is plenty.'
        }
      />
      <div className="generate-row">
        <Button variant="primary" icon={<Wand2 size={15} />} disabled={fromRecord && !hasNotes} onClick={run}>
          {fromRecord ? (existing ? 'Update from record' : 'Draft from record') : existing ? 'Update plan' : 'Draft plan'}
        </Button>
      </div>
    </section>
  )
}
