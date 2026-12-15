import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { Check, Keyboard, Loader2, Mic, Square } from 'lucide-react'
import { formatElapsed, useDictation, type DictationController } from '../lib/useDictation'
import { useCommand, useStore } from '../store'
import { AutoTextarea, Kbd } from './ui'

/** Records into `value`: each finished segment is appended, so clinicians can dictate in bursts, type, or both. With `live`, it's transcribed as they talk. */
export function useTranscript(value: string, onChange: (next: string) => void, live = false): DictationController {
  const { toast } = useStore()
  const latest = useRef(value)
  latest.current = value
  return useDictation(
    (text, join) => {
      const current = latest.current.trimEnd()
      const next = current ? `${current}${join === 'continue' ? ' ' : '\n\n'}${text}` : text
      latest.current = next
      onChange(next)
    },
    (message) => toast(message, 'error'),
    live
  )
}

interface DictationProps {
  value: string
  onChange(next: string): void
  placeholder: string
  autoFocusRecord?: boolean
  focused?: boolean
  compact?: boolean
  dock?: ReactNode
  /** A finish action beside the surface stops the mic itself (true whenever there's a dock). */
  finishable?: boolean
  /** Live coverage says everything the note needs has been said. */
  ready?: boolean
}

/**
 * Big record button + editable transcript. With `dock`, the transcript becomes a
 * full-page writing surface and the record control sits in a sticky bar at the
 * bottom alongside the dock content. Pass `controller` (from useTranscript) when
 * the parent needs to drive the recorder, e.g. to finish and generate in one press.
 * Only one Dictation should be mounted at a time: each one answers ⌘R.
 */
export function Dictation(props: DictationProps) {
  const controller = useTranscript(props.value, props.onChange)
  return <DictationSurface {...props} controller={controller} />
}

export function DictationSurface({ value, onChange, placeholder, autoFocusRecord = false, focused = false, compact = false, dock, finishable = !!dock, ready = false, controller: dictation }: DictationProps & { controller: DictationController }) {
  useCommand('record', dictation.toggle)

  const [typing, setTyping] = useState(!!value)
  const recording = dictation.state === 'recording'
  const stage = focused && !typing && (!value || recording)
  const button = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    if (autoFocusRecord) button.current?.focus()
  }, [autoFocusRecord])

  // The textarea grows after the browser has scrolled to the caret, and the sticky dock
  // covers the bottom of the view, so keep the line being written just above the dock.
  const text = useRef<HTMLTextAreaElement>(null)
  const dockRef = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    const el = text.current
    if (focused && el && document.activeElement !== el && value) el.scrollTop = el.scrollHeight
  }, [value, focused, stage])
  useLayoutEffect(() => {
    const el = text.current
    if (focused) return
    if (!dock || !el || !dockRef.current || document.activeElement !== el || el.selectionEnd !== el.value.length) return
    const overlap = el.getBoundingClientRect().bottom - dockRef.current.getBoundingClientRect().top + 12
    if (overlap > 0) scrollParent(el)?.scrollBy({ top: overlap })
  }, [value, focused, stage, dock])

  const bars = Array.from({ length: 5 }, (_, i) => Math.max(0.15, Math.min(1, dictation.level * (1.4 - Math.abs(i - 2) * 0.3))))

  const label = recording ? 'Stop' : dictation.state === 'starting' ? 'Starting…' : value.trim() ? 'Add dictation' : 'Start dictation'
  const bar = (
    <div className="dictation-bar">
      <button
        ref={button}
        className={`record-btn ${recording ? 'on' : ''}`}
        onClick={dictation.toggle}
        disabled={dictation.state === 'starting'}
        aria-label={recording ? 'Stop dictation' : 'Start dictation'}
      >
        {recording ? <Square size={dock ? 15 : 18} fill="currentColor" /> : <Mic size={dock ? 19 : 22} />}
        {focused && <>{label} <Kbd>⌘R</Kbd></>}
      </button>
      <div className="dictation-status" role="status">
        {recording ? (
          <>
            <span className="meter" aria-hidden>
              {bars.map((h, i) => (
                <i key={i} style={{ transform: `scaleY(${h})` }} />
              ))}
            </span>
            <span className="rec-time">{formatElapsed(dictation.elapsed)}</span>
            {ready && (
              <span className="ready-pill" title="Everything the note needs has been covered. Keep going, or press ⌘↵.">
                <Check size={12} strokeWidth={3} /> Covered
              </span>
            )}
            {dictation.heard ? (
              <span className="live-caption" title={dictation.heard}>
                <span>{dictation.heard.slice(-160)}</span>
              </span>
            ) : focused ? <span className="muted">Recording</span> : finishable ? (
              <span className="muted">
                Listening… <Kbd>⌘↵</Kbd> when you’re done
              </span>
            ) : (
              <span className="muted">
                Listening… click or press <Kbd>⌘R</Kbd> to stop
              </span>
            )}
          </>
        ) : dictation.pending > 0 ? (
          <span className="muted">
            <Loader2 size={14} className="spin" /> Transcribing…
          </span>
        ) : (
          <span className="muted">
            {focused ? (value.trim() ? null : 'or type above') : dock ? (
              <>
                <Kbd>⌘R</Kbd> {value ? 'to add more' : 'to dictate'}, or just type
              </>
            ) : (
              <>
                {value ? 'Add more' : 'Dictate'} with <Kbd>⌘R</Kbd>, or type below
              </>
            )}
          </span>
        )}
      </div>
    </div>
  )

  const typeInstead = () => {
    setTyping(true)
    requestAnimationFrame(() => text.current?.focus())
  }

  if (dock)
    return (
      <div
        className={`dictation page ${recording ? 'is-recording' : ''}`}
        // The blank space between the text and the dock belongs to the writing surface.
        onMouseDown={(e) => {
          const el = text.current
          if (e.target !== e.currentTarget || !el) return
          e.preventDefault()
          el.focus()
          el.setSelectionRange(el.value.length, el.value.length)
        }}
      >
        {stage && (
          <div className="voice-stage">
            <button
              className="voice-start"
              ref={button}
              onClick={dictation.toggle}
              disabled={dictation.state === 'starting'}
              aria-label={recording ? 'Stop dictation' : 'Start dictation'}
            >
              <span className="voice-line" aria-hidden>
                <SoundWave level={dictation.level} recording={recording} />
                <span className="voice-circle">
                  {recording ? <Square size={24} fill="currentColor" /> : dictation.state === 'starting' ? <Loader2 className="spin" /> : <Mic size={34} />}
                </span>
                <SoundWave level={dictation.level} recording={recording} />
              </span>
              <span className="voice-title">
                {recording ? 'Stop dictation' : label} <Kbd>⌘R</Kbd>
              </span>
            </button>
            <div className="voice-hint">
              {recording ? (
                <>
                  <span className="rec-time">Recording · {formatElapsed(dictation.elapsed)}</span>
                  {ready && <span className="ready-pill">Covered</span>}
                  {(value || dictation.heard) && <span className="voice-last">{(value + ' ' + dictation.heard).trim().slice(-130)}</span>}
                </>
              ) : dictation.pending ? <span role="status">Transcribing…</span> : placeholder}
            </div>
          </div>
        )}
        <textarea hidden={stage} aria-label="Session dictation" ref={text} className="dictation-text" value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} spellCheck />
        <div className="dictation-dock" ref={dockRef}>
          {stage ? (
            <button className="type-instead" onClick={typeInstead}>
              <Keyboard size={18} /> {recording ? 'Open transcript' : 'Type instead'}
            </button>
          ) : bar}
          {dock}
        </div>
      </div>
    )

  return (
    <div className={`dictation ${recording ? 'is-recording' : ''} ${compact ? 'compact' : ''}`}>
      {bar}
      <AutoTextarea className="dictation-text" value={value} minRows={compact ? 4 : 7} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} spellCheck />
    </div>
  )
}

// The idle shape is decorative. During capture its height follows the existing mic level.
const wave = Array.from({ length: 34 }, (_, i) =>
  (0.15 + 0.85 * Math.sin(i * 0.43) ** 2) * Math.sin(Math.PI * (i + 1) / 35)
)

function SoundWave({ level, recording }: { level: number; recording: boolean }) {
  return (
    <span className="voice-wave" style={{ transform: recording ? `scaleY(${Math.max(0.08, level * 1.8)})` : undefined }}>
      {wave.map((height, i) => (
        <i key={i} style={{ height: 3 + height * 44 }} />
      ))}
    </span>
  )
}

function scrollParent(el: HTMLElement): HTMLElement | null {
  for (let p = el.parentElement; p; p = p.parentElement) if (/(auto|scroll)/.test(getComputedStyle(p).overflowY)) return p
  return null
}
