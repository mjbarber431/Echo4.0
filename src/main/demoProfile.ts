import type { Client, MobileMemo, Note } from '../shared/types'
import { defaultAttestations, todayISO } from '../shared/compliance'

const names = [
  'Ada Summers', 'Alex Chen', 'Alex Rivera', 'Amara Woods', 'Ari Ellis', 'Ben Emerson',
  'Blair Patel', 'Callum Brooks', 'Cam Reed', 'Casey Kim', 'Charlie Morgan', 'Dana Park',
  'Devon Taylor', 'Drew Flores', 'Eli Grey', 'Emery Scott', 'Finn Ellis', 'Frankie Lane',
  'Gabriel Ortiz', 'Hallie White', 'Isla Reed', 'Jae Wilson', 'Jamie Lin', 'Jordan West',
  'Jules Carter', 'Kai Okafor', 'Kit Morris', 'Lena Bell', 'Leo Bennett', 'Maya Sinclair',
  'Mira Avery', 'Morgan Reid', 'Nora Riley', 'Owen Taylor', 'Parker James', 'Pia Quinn',
  'Quinn Brooks', 'Remy Torres', 'Robin Hayes', 'Sam Montgomery-Santos'
]

const topics = ['sleep routine', 'work stress', 'communication', 'daily planning', 'social connection']

/** Fictional data for npm run dev:demo. No input files, accounts or existing records. */
export function demoProfile(now = new Date()) {
  const date = (days: number) => {
    const d = new Date(now)
    d.setDate(d.getDate() - days)
    return d
  }
  const stamp = now.toISOString()
  const clients: Client[] = names.map((name, i) => {
    const id = 'sample-' + (i + 1)
    const topic = topics[i % topics.length]
    const intake = [3, 12, 20, 34].includes(i)
    return {
      id, name, pronouns: '', setting: i % 3 ? 'office' : 'telehealth-home',
      status: [9, 17, 25, 33].includes(i) ? 'discharged' : 'active',
      diagnoses: [], planHistory: [], scratchpad: '', createdAt: date(120).toISOString(), updatedAt: stamp,
      context: intake ? '' : `Recent visits focused on ${topic}. The client planned to track one small change between sessions.`,
      planChartDue: [6, 23, 29].includes(i),
      plan: intake ? null : {
        frequency: 'Weekly', modalities: 'Individual', dischargeCriteria: '', updatedAt: stamp,
        lastReviewed: todayISO(date(90)), reviewDate: todayISO(date(i % 6 === 1 ? 2 : -30)),
        goals: [`Build a consistent approach to ${topic}.`, 'Practice a coping skill three times a week.'].map((goal, j) => ({
          id: id + '-goal-' + j, goal, problem: topic, objectives: [], interventions: '',
          progress: '', status: 'in_progress', targetDate: null, createdAt: stamp, updatedAt: stamp
        }))
      }
    }
  })
  const notes: Note[] = []
  clients.forEach((client, i) => {
    const topic = topics[i % topics.length]
    const add = (days: number, stage: 'history' | 'transfer' | 'review' | 'dictated' | 'empty') => {
      const time = date(days)
      const at = time.toISOString()
      const final = stage === 'history' || stage === 'transfer'
      const written = final || stage === 'review'
      const type = !client.plan ? 'intake' : i === 30 && stage !== 'history' ? 'termination' : 'progress'
      const dictation = `We discussed ${topic} and reviewed the past week. The client chose a small change to try before the next visit.`
      notes.push({
        id: client.id + '-' + days, clientId: client.id, type, format: 'SOAP', status: final ? 'final' : 'draft',
        session: { date: todayISO(time), cpt: type === 'intake' ? '90791' : i % 2 ? '90834' : '90837', setting: client.setting, participants: 'Client' },
        attest: defaultAttestations(), dictation: stage === 'empty' ? '' : dictation,
        sections: written ? [{ heading: 'Session summary', body: dictation }, { heading: 'Plan', body: 'Review progress toward goal 1 at the next visit.' }] : [],
        reviewItems: stage === 'review' && i % 2 ? ['Confirm the next appointment date.'] : [],
        suggestions: null, generatedAt: written ? at : null, finalizedAt: final ? at : null, copiedAt: stage === 'history' ? at : null,
        source: 'desktop', createdAt: at, updatedAt: at
      })
    }
    if (client.plan) for (let week = 1; week <= 2 + i % 5; week++) add(week * 7, 'history')
    if (client.status === 'discharged' || i === 34) return
    if (i === 3 || i === 12) add(0, 'empty')
    else if (i === 20 || i === 30 || i % 4 === 1) add(i % 5, 'review')
    else if (i % 4 === 2) add(i % 6, 'transfer')
    else if (i % 4 === 3) add(i % 3, i % 8 === 3 ? 'empty' : 'dictated')
  })
  const inbox: MobileMemo[] = [0, 4, 8, 16, 24].map((i, index) => ({
    id: 'memo-' + i, durationSec: 45 + i * 3, receivedAt: stamp,
    recordedAt: new Date(now.getTime() - (index + 1) * 3600000).toISOString(),
    transcript: `${i === 8 ? '' : clients[i].name + '. '}Discussed ${topics[i % topics.length]} and a new routine to try this week. Check in on the practice log next session.`
  }))
  return { clients, notes, inbox }
}
