import { ChevronLeft, ChevronRight } from 'lucide-react'

/** One-based page numbers, shared by the Library and the document editor. */
export function PageControls({ page, count, onPick }: { page: number; count: number; onPick(page: number): void }) {
  if (count < 2) return null
  return (
    <div className="page-controls" role="group" aria-label="Pages">
      <button className="icon-btn" aria-label="Previous page" disabled={page <= 1} onClick={() => onPick(page - 1)}><ChevronLeft size={17} /></button>
      <select aria-label="Go to page" value={page} onChange={(e) => onPick(Number(e.target.value))}>
        {Array.from({ length: count }, (_, i) => <option key={i} value={i + 1}>{i + 1} / {count}</option>)}
      </select>
      <button className="icon-btn" aria-label="Next page" disabled={page >= count} onClick={() => onPick(page + 1)}><ChevronRight size={17} /></button>
    </div>
  )
}
