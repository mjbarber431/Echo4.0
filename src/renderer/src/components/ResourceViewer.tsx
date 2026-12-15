import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { AppWindow, ChevronLeft, ChevronRight, MonitorUp, ArrowUpRight, Eye, FolderOpen, Globe, Layers, X } from 'lucide-react'
import { KIND_LABEL, partLabel, partUrl, resourceById, resourceWhere, type Resource, type ResourcePart } from '@shared/resources'
import { api, errorMessage } from '../lib/util'
import { useStore } from '../store'
import { KIND_ICON } from '../views/LibraryView'
import { Button } from './ui'
import { AssignToClient } from './Documents'
import { canAssign } from '@shared/documents'
import { PageControls } from './PageControls'
import libraryPages from '../lib/libraryPages.json'

const pageCounts: Record<string, number> = libraryPages.counts
const slideRatios: Record<string, number> = libraryPages.landscape
const APP_FOR: Record<string, string> = { pdf: 'Preview', doc: 'Word', docx: 'Word', rtf: 'TextEdit', ppt: 'Keynote', pptx: 'Keynote', xls: 'Numbers', xlsx: 'Numbers', mp3: 'Music', m4a: 'Music' }
const extOf = (file: string) => file.split('.').pop()?.toLowerCase() ?? ''

/** Shows a Library resource inside Echo: PDFs, pages, Word files, slides, audio. */
interface CoverProps {
  covered: boolean
  onCover(value: boolean): void
}

export function ResourceViewer(props: CoverProps) {
  const { viewing } = useStore()
  const r = viewing && resourceById(viewing)
  return r ? <Viewer key={r.id} r={r} {...props} /> : null
}

function Viewer({ r, covered, onCover }: { r: Resource } & CoverProps) {
  const { viewResource, toast } = useStore()
  const parts = r.parts ?? []
  const [index, setIndex] = useState(() => Math.max(0, parts.findIndex((p) => p.label !== 'Overview')))
  const [stage, setStage] = useState<'preview' | 'present' | 'ended'>(covered ? 'ended' : 'preview')
  const presenting = stage === 'present'
  const [page, setPage] = useState(1)
  const [continuous, setContinuous] = useState(false)
  const id = r.id + '/' + index
  const part = parts[index]
  const count = pageCounts[id] ?? r.pages ?? 1
  const pdf = part?.format === 'pdf' && !libraryPages.images.includes(id)
  const paged = pdf && !continuous
  const root = useRef<HTMLDivElement>(null)
  const pick = (i: number) => {
    if (i === index || !parts[i]) return
    setIndex(i)
    setPage(1)
    setContinuous(false)
  }
  useLayoutEffect(() => {
    const previous = document.activeElement
    return () => { if (previous instanceof HTMLElement) previous.focus({ preventScroll: true }) }
  }, [])
  useLayoutEffect(() => { root.current?.focus() }, [stage])
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.altKey) return
      if (root.current?.querySelector('.assign-menu')) return
      if (e.key === 'Escape') {
        e.stopImmediatePropagation()
        if (presenting) setStage('ended')
        else if (stage === 'preview') viewResource(null)
        return
      }
      if (stage === 'ended') return
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLSelectElement) return
      const step = ['ArrowRight', 'PageDown'].includes(e.key) ? 1 : ['ArrowLeft', 'PageUp'].includes(e.key) ? -1 : 0
      if (!step) return
      e.preventDefault()
      if (paged && count > 1) setPage((n) => Math.max(1, Math.min(count, n + step)))
      else pick(index + step)
    }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  })

  const Icon = KIND_ICON[r.kind]
  const parent = r.parent ? resourceById(r.parent) : undefined
  const fail = (err: unknown) => toast(errorMessage(err), 'error')
  const original = part ? (part.original ?? part.file) : ''

  const appLabel = 'Open in ' + (APP_FOR[extOf(original)] ?? 'app')
  const ratio = slideRatios[id]

  return (
    <div ref={root} tabIndex={-1} className={stage === 'preview' ? 'viewer-scrim' : 'viewer-scrim library-stage'} onMouseDown={(e) => stage === 'preview' && e.target === e.currentTarget && viewResource(null)}>
      {stage === 'ended' ? (
        <div className="stage-end" role="dialog" aria-label="Presentation ended">
          <MonitorUp size={30} />
          <h2>Presentation ended</h2>
          <p>Stop sharing your screen before returning to Echo.</p>
          <div className="row gap">
            <Button onClick={() => setStage('present')}>Resume</Button>
            <Button variant="primary" onClick={() => { onCover(false); setStage('preview') }}>Return to Echo</Button>
          </div>
        </div>
      ) : (
        <aside className="viewer" role="dialog" aria-modal="true" aria-label={r.title}>
          <header className="viewer-head">
            <span className={`lib-icon kind-${r.kind}`}>
              <Icon size={15} />
            </span>
            <div className="viewer-title">
              <h2 title={r.title}>{r.title}</h2>
              <div className="lib-meta">
                {[KIND_LABEL[r.kind], r.topic, r.source === 'acbs' ? 'ACBS' : resourceWhere(r)].filter(Boolean).join(' · ')}
              </div>
            </div>
            <div className="viewer-actions">
              {presenting ? <Button size="sm" onClick={() => setStage('ended')}>End presentation</Button> : <>
                {part && <Button size="sm" variant="primary" icon={<MonitorUp size={14} />} title="Show just this resource in Echo without assigning it" onClick={() => { setContinuous(false); onCover(true); setStage('present') }}>Present</Button>}
                {canAssign(r) && <AssignToClient resourceId={r.id} />}
                {parent && (
                  <Button size="sm" variant="ghost" icon={<Layers size={14} />} onClick={() => viewResource(parent.id)} title={`Open all of ${parent.title}`}>
                    Whole document
                  </Button>
                )}
                {part && (part.format !== 'html' || part.original) && (
                  <Button size="sm" className="external-app" aria-label={appLabel} variant="ghost" icon={<AppWindow size={14} />} onClick={() => api().openResourceApp(r.id, index).catch(fail)} title={appLabel}>
                    {appLabel}
                  </Button>
                )}
                {part && (
                  <button className="icon-btn" onClick={() => api().revealResource(r.id)} title="Show in Finder" aria-label="Show in Finder">
                    <FolderOpen size={15} />
                  </button>
                )}
                {r.url && (
                  <button className="icon-btn" onClick={() => api().openResourceWeb(r.id).catch(fail)} title={r.source === 'acbs' ? 'Open on contextualscience.org' : 'Open the website'} aria-label="Open on the web">
                    <Globe size={15} />
                  </button>
                )}
                <button className="icon-btn" onClick={() => viewResource(null)} aria-label="Close" title="Close (Esc)">
                  <X size={16} />
                </button>
              </>}
            </div>
          </header>

          {(parts.length > 1 || pdf) && (
            <nav className="resource-navigation" aria-label="Resource navigation">
              {parts.length > 1 && <div className="file-controls">
                <button className="icon-btn" aria-label="Previous attachment" disabled={!index} onClick={() => pick(index - 1)}><ChevronLeft size={17} /></button>
                <select aria-label="Resource attachment" value={index} onChange={(e) => pick(Number(e.target.value))} title={partLabel(part)}>
                  {parts.map((p, i) => <option key={i} value={i}>{i + 1} / {parts.length} · {partLabel(p)}</option>)}
                </select>
                <button className="icon-btn" aria-label="Next attachment" disabled={index === parts.length - 1} onClick={() => pick(index + 1)}><ChevronRight size={17} /></button>
              </div>}
              {paged && <PageControls count={count} page={page} onPick={setPage} />}
              {pdf && <Button size="sm" variant="ghost" title={continuous ? 'Fit one page at a time' : 'Open continuous scrolling, zoom and PDF tools'} onClick={() => setContinuous(!continuous)}>
                {continuous ? 'Page view' : 'Scroll & zoom'}
              </Button>}
            </nav>
          )}

          <div className="viewer-body">
            {/* Chromium only reliably applies the PDF fragment to a fresh frame. */}
            {paged ? (
              <iframe
                key={id + '-' + page}
                className="viewer-frame fitted-page"
                style={ratio ? { height: `min(100%, calc((100cqw - 16px) / ${ratio} + 5px))` } : undefined}
                tabIndex={-1}
                title={partLabel(part) + ', page ' + page}
                src={partUrl(r.id, index) + '#page=' + page + '&view=Fit&toolbar=0'}
              />
            ) : part ? (
              <PartView key={id} r={r} part={part} index={index} page={page} onQuickLook={() => api().quickLookResource(r.id, index).catch(fail)} />
            ) : (
              <WebOnly r={r} onOpen={() => api().openResourceWeb(r.id).catch(fail)} />
            )}
          </div>
        </aside>
      )}
    </div>
  )
}

function PartView({ r, part, index, page, onQuickLook }: { r: Resource; part: ResourcePart; index: number; page: number; onQuickLook(): void }) {
  const src = partUrl(r.id, index)
  switch (libraryPages.images.includes(r.id + '/' + index) ? 'image' : part.format) {
    case 'pdf':
      return <iframe className="viewer-frame" src={src + `#page=${page}`} title={part.label} />
    case 'html':
      // No scripts; links open in the browser.
      return <iframe className="viewer-frame page" src={src} title={part.label} sandbox="allow-popups allow-popups-to-escape-sandbox" />
    case 'image':
      return (
        <div className="viewer-media">
          <img src={src} alt={part.label} />
        </div>
      )
    case 'audio':
      return (
        <div className="viewer-media audio">
          <p>{part.label.replace(/\.[a-z0-9]+$/i, '')}</p>
          <audio controls src={src} />
        </div>
      )
    case 'office':
      return (
        <div className="viewer-media office">
          {part.thumb ? <img src={partUrl(r.id, index, true)} alt={`First page of ${part.label}`} /> : <p className="muted">No preview of this file yet.</p>}
          <Button variant="primary" icon={<Eye size={15} />} onClick={onQuickLook}>
            Preview every page
          </Button>
        </div>
      )
    default:
      return (
        <div className="viewer-media">
          <p className="muted">Echo can’t show this kind of file. Open it in its app instead.</p>
        </div>
      )
  }
}

function WebOnly({ r, onOpen }: { r: Resource; onOpen(): void }) {
  return (
    <div className="viewer-media web">
      {r.note && <p>{r.note}</p>}
      <p className="muted">{r.source === 'acbs' ? 'This ACBS resource has no attachment; its content is on the ACBS page.' : 'This is a website rather than a document.'}</p>
      <Button variant="primary" icon={<ArrowUpRight size={15} />} onClick={onOpen}>
        Open {r.source === 'acbs' ? 'on contextualscience.org' : 'the website'}
      </Button>
    </div>
  )
}
