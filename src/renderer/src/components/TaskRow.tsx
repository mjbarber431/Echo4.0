import type { ReactNode } from 'react'
import { ChevronRight } from 'lucide-react'
import type { Client } from '@shared/types'
import { Avatar } from './ui'

interface Props {
  client: Client
  onOpen(): void
  icon: ReactNode
  children: ReactNode
  aside?: ReactNode
  title?: string
}

/** The primary target covers the row. Secondary controls remain independent keyboard stops. */
export function TaskRow({ client, onOpen, icon, children, aside, title }: Props) {
  return (
    <div className="list-row task">
      <button className="task-open" onClick={onOpen} title={title}>
        <Avatar id={client.id} name={client.name} size={32} />
        <b>{client.name}</b>
        <span className="task-detail">{icon} <span>{children}</span></span>
      </button>
      {aside}
      <ChevronRight size={16} aria-hidden />
    </div>
  )
}
