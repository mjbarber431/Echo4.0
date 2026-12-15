import { CalendarDays, NotebookPen, UserPlus } from 'lucide-react'
import { todayISO } from '@shared/compliance'
import { useStore } from '../store'
import { longDate } from '../lib/util'
import { Button, Kbd } from '../components/ui'
import { QueueSections, type QueuePosition } from './Queue'

export function ClientsView({ position, onNewClient, onNewNote }: { position: QueuePosition; onNewClient(): void; onNewNote(): void }) {
  const { clients } = useStore()
  const canStart = clients.some((c) => c.status === 'active')

  return (
    <div className="page today">
      <div className="today-body">
        <header className="today-hero">
          <p><CalendarDays size={15} /> {longDate(todayISO())}</p>
          <h1>{clients.length ? 'Work queue' : 'Welcome to Echo'}</h1>
          {canStart ? (
            <Button variant="primary" icon={<NotebookPen size={16} />} onClick={onNewNote}>
              New note <Kbd>⌘N</Kbd>
            </Button>
          ) : (
            <Button variant="primary" icon={<UserPlus size={16} />} onClick={onNewClient}>
              {clients.length ? 'Add a client' : 'Add your first client'}
            </Button>
          )}
        </header>
        {!clients.length && (
          <div className="start-empty">
            <h2>Start with a name</h2>
            <p className="muted">Add a client to begin an intake or treatment plan. Drafts and notes ready for review will appear here.</p>
          </div>
        )}
        <QueueSections position={position} />
      </div>
    </div>
  )
}
