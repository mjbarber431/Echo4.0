import { useEffect, useRef, type ReactNode } from 'react'

/** Leave a menu open while moving between its trigger and the choices. */
export function Popup({ className = 'menu', onDismiss, children }: { className?: string; onDismiss(): void; children: ReactNode }) {
  const menu = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const owner = menu.current?.parentElement
    const outside = (e: Event) => {
      if (e.target instanceof Node && !owner?.contains(e.target)) onDismiss()
    }
    const escape = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || e.defaultPrevented) return
      e.preventDefault()
      e.stopPropagation()
      owner?.querySelector('button')?.focus()
      onDismiss()
    }
    document.addEventListener('pointerdown', outside)
    document.addEventListener('focusin', outside)
    document.addEventListener('keydown', escape, true)
    return () => {
      document.removeEventListener('pointerdown', outside)
      document.removeEventListener('focusin', outside)
      document.removeEventListener('keydown', escape, true)
    }
  }, [onDismiss])
  return <div className={className} ref={menu}>{children}</div>
}
