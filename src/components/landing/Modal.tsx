'use client'

import { useEffect, useId, useRef, type ReactNode } from 'react'

export function Modal({
  title,
  onClose,
  children,
}: {
  title: string
  onClose: () => void
  children: ReactNode
}) {
  const pointerOnBackdrop = useRef(false)
  const panelRef = useRef<HTMLDivElement>(null)
  const titleId = useId()

  useEffect(() => {
    const previouslyFocused =
      document.activeElement instanceof HTMLElement ? document.activeElement : null

    function onKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => {
      window.removeEventListener('keydown', onKeyDown)
      previouslyFocused?.focus?.()
    }
  }, [onClose])

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center bg-black/60 p-4"
      onPointerDown={(event) => {
        pointerOnBackdrop.current = event.target === event.currentTarget
      }}
      onPointerUp={(event) => {
        if (pointerOnBackdrop.current && event.target === event.currentTarget) {
          onClose()
        }
        pointerOnBackdrop.current = false
      }}
    >
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className="max-h-[85dvh] w-full max-w-md overflow-auto rounded-2xl bg-[#152038] p-5 ring-1 ring-white/15"
        onPointerDown={(event) => {
          pointerOnBackdrop.current = false
          event.stopPropagation()
        }}
      >
        <div className="mb-4 flex items-center justify-between gap-2">
          <h3 id={titleId} className="min-w-0 truncate text-lg">
            {title}
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="shrink-0 rounded-md p-1 text-slate-400 hover:bg-white/10 hover:text-white"
            aria-label="Close"
          >
            ✕
          </button>
        </div>
        {children}
      </div>
    </div>
  )
}
