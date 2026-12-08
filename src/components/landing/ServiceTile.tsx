'use client'

import type { DragEvent } from 'react'
import type { DisplayService } from '@/lib/config/types'
import type { GlanceResult } from '@/lib/integrations/types'
import {
  classifyGlanceAttention,
  type GlanceAttention,
} from '@/lib/landing/glance-attention'
import { serviceHref } from '@/lib/landing/service-href'
import { tagClass } from '@/lib/ui/tag-colors'

const ATTENTION_BADGE: Record<GlanceAttention, string> = {
  ok: 'bg-emerald-400/20 text-emerald-200',
  warn: 'bg-amber-400/20 text-amber-100',
  error: 'bg-rose-400/20 text-rose-200',
}

const ATTENTION_TILE: Record<GlanceAttention, string> = {
  ok: '',
  warn: 'bg-amber-400/5 ring-amber-400/45',
  error: 'bg-rose-400/5 ring-rose-400/45',
}

const MAX_TILE_TAGS = 2

export function ServiceLogo({
  service,
  className,
}: {
  service: Pick<DisplayService, 'name' | 'logo'>
  className: string
}) {
  if (!service.logo) {
    return (
      <div
        className={`flex shrink-0 items-center justify-center rounded-xl bg-white/15 text-base font-semibold sm:text-lg ${className}`}
      >
        {service.name.slice(0, 1)}
      </div>
    )
  }

  return <img src={service.logo} alt="" className={`shrink-0 object-contain ${className}`} />
}

export function ServiceTile({
  service,
  href,
  openInSameTab,
  compact,
  dense,
  zone,
  activeTags,
  editMode,
  pinned,
  isDragging,
  isDropTarget,
  canMoveLeft,
  canMoveRight,
  onTagClick,
  onGlanceClick,
  onEdit,
  onTogglePin,
  onDelete,
  onMoveLeft,
  onMoveRight,
  onDragBegin,
  onDragHover,
  onDragEnd,
  onDropCommit,
  glance,
}: {
  service: DisplayService
  href?: string
  openInSameTab?: boolean
  compact?: boolean
  dense?: boolean
  zone: 'grid' | 'pinned'
  activeTags: readonly string[]
  editMode?: boolean
  pinned?: boolean
  isDragging?: boolean
  isDropTarget?: boolean
  canMoveLeft?: boolean
  canMoveRight?: boolean
  onTagClick: (tag: string) => void
  onGlanceClick?: () => void
  onEdit?: () => void
  onTogglePin?: () => void
  onDelete?: () => void
  onMoveLeft?: () => void
  onMoveRight?: () => void
  onDragBegin?: (zone: 'grid' | 'pinned', id: string) => void
  onDragHover?: (zone: 'grid' | 'pinned', id: string) => void
  onDragEnd?: () => void
  onDropCommit?: () => void
  glance?: GlanceResult
}) {
  function onDragStart(event: DragEvent) {
    event.dataTransfer.setData('text/plain', JSON.stringify({ zone, id: service.id }))
    event.dataTransfer.effectAllowed = 'move'
    onDragBegin?.(zone, service.id)
  }

  function onDragOver(event: DragEvent) {
    event.preventDefault()
    event.dataTransfer.dropEffect = 'move'
    onDragHover?.(zone, service.id)
  }

  function onDrop(event: DragEvent) {
    event.preventDefault()
    onDropCommit?.()
  }

  const attention = glance ? classifyGlanceAttention(glance) : 'ok'
  const zoneRing = zone === 'pinned' && attention === 'ok' ? 'ring-sky-400/40' : 'ring-white/10'
  const attentionTile = ATTENTION_TILE[attention]
  const tileRing = attention === 'ok' ? zoneRing : ''
  const targetUrl = href ?? serviceHref(service)

  const visibleTags = service.tags.slice(0, MAX_TILE_TAGS)
  const hiddenTagCount = Math.max(0, service.tags.length - visibleTags.length)

  const logoSize = compact || dense ? 'h-7 w-7' : 'h-8 w-8 sm:h-10 sm:w-10'
  const tileSize = compact
    ? 'min-h-[7.25rem] w-28 shrink-0 sm:w-32'
    : dense
      ? 'min-h-[6.75rem] w-full'
      : 'min-h-[7.75rem] w-full sm:aspect-square'

  const tileBody = (
    <div className="flex min-h-0 w-full min-w-0 flex-1 flex-col items-center justify-center px-1 pt-2">
      <ServiceLogo service={service} className={logoSize} />
      <div
        title={service.name}
        className={`w-full truncate text-center ${compact || dense ? 'mt-1 text-[11px]' : 'mt-1.5 text-xs'}`}
      >
        {service.name}
      </div>
    </div>
  )

  const interactiveClassName =
    'flex min-h-0 w-full min-w-0 flex-1 flex-col items-center rounded-xl text-inherit no-underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400'

  return (
    <div
      data-attention-tile={attention}
      draggable={editMode}
      onDragStart={onDragStart}
      onDragOver={onDragOver}
      onDragEnd={() => onDragEnd?.()}
      onDrop={onDrop}
      className={`group relative flex min-w-0 flex-col items-center overflow-hidden rounded-2xl bg-white/8 p-2 ring-1 ring-inset transition-[transform,box-shadow,opacity,background-color] duration-150 ${!editMode ? 'hover:bg-white/12' : ''} ${tileSize} ${tileRing} ${attentionTile} ${editMode ? 'cursor-grab active:cursor-grabbing' : ''} ${isDragging ? 'opacity-0' : ''} ${isDropTarget ? 'ring-2 ring-amber-300/80 shadow-[0_0_0_4px_rgba(251,191,36,0.15)]' : ''}`}
    >
      {onTogglePin && (
        <button
          type="button"
          className={`absolute top-1.5 left-1.5 z-10 rounded-md p-1 text-sm leading-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 ${
            pinned
              ? 'text-amber-300'
              : editMode
                ? 'text-slate-400 hover:text-amber-200'
                : 'hidden text-slate-400 group-hover:block focus-visible:block'
          }`}
          onClick={(event) => {
            event.preventDefault()
            event.stopPropagation()
            onTogglePin()
          }}
          aria-label={pinned ? 'Unpin' : 'Pin'}
        >
          ★
        </button>
      )}
      {editMode && onDelete && (
        <button
          type="button"
          className="absolute top-1.5 right-1.5 z-10 rounded-md bg-black/40 p-1 text-rose-300 hover:bg-rose-500/20 hover:text-rose-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-400"
          onClick={(event) => {
            event.preventDefault()
            event.stopPropagation()
            onDelete()
          }}
          onMouseDown={(event) => event.stopPropagation()}
          aria-label={`Delete ${service.name}`}
        >
          <svg viewBox="0 0 16 16" className="h-3.5 w-3.5" fill="none" aria-hidden>
            <path
              d="M3.5 4.5h9M6 4.5V3.5a1 1 0 0 1 1-1h2a1 1 0 0 1 1 1v1M5 4.5l.5 8.5h5L11 4.5"
              stroke="currentColor"
              strokeWidth="1.25"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        </button>
      )}
      {editMode && onEdit ? (
        <button
          type="button"
          className={interactiveClassName}
          onClick={onEdit}
          aria-label={`Edit ${service.name}`}
        >
          {tileBody}
        </button>
      ) : (
        <a
          href={targetUrl}
          target={openInSameTab ? undefined : '_blank'}
          rel={openInSameTab ? undefined : 'noopener noreferrer'}
          className={interactiveClassName}
        >
          {tileBody}
        </a>
      )}
      <div className="flex h-5 w-full min-w-0 shrink-0 items-center justify-center pb-0.5">
        {glance ? (
          onGlanceClick && !editMode ? (
            <button
              type="button"
              data-attention={attention}
              title={glance.text}
              onClick={(event) => {
                event.preventDefault()
                event.stopPropagation()
                onGlanceClick()
              }}
              className={`max-w-full truncate rounded-full px-1.5 py-0.5 text-[10px] leading-none transition-opacity hover:brightness-110 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 ${ATTENTION_BADGE[attention]} ${glance.status === 'stale' ? 'opacity-50' : ''}`}
            >
              {glance.text}
            </button>
          ) : (
            <div
              data-attention={attention}
              title={glance.text}
              className={`max-w-full truncate rounded-full px-1.5 py-0.5 text-[10px] leading-none ${ATTENTION_BADGE[attention]} ${glance.status === 'stale' ? 'opacity-50' : ''}`}
            >
              {glance.text}
            </div>
          )
        ) : null}
      </div>
      {service.tags.length > 0 && !editMode && (
        <div className="flex max-w-full flex-wrap justify-center gap-0.5 pt-0.5">
          {visibleTags.map((tag) => (
            <button
              key={tag}
              type="button"
              className={`max-w-full truncate rounded-full px-1.5 py-px text-[9px] ${tagClass(tag, activeTags.includes(tag))}`}
              onClick={(event) => {
                event.preventDefault()
                event.stopPropagation()
                onTagClick(tag)
              }}
            >
              {tag}
            </button>
          ))}
          {hiddenTagCount > 0 && (
            <span
              title={service.tags.slice(MAX_TILE_TAGS).join(', ')}
              className="rounded-full bg-white/10 px-1.5 py-px text-[9px] text-slate-300"
            >
              +{hiddenTagCount}
            </span>
          )}
        </div>
      )}
      {editMode && (onMoveLeft || onMoveRight) && (
        <div className="mt-1 flex w-full items-center justify-center gap-1">
          <button
            type="button"
            disabled={!canMoveLeft}
            aria-label={`Move ${service.name} earlier`}
            onClick={(event) => {
              event.preventDefault()
              event.stopPropagation()
              onMoveLeft?.()
            }}
            className="rounded-md bg-white/10 px-2 py-0.5 text-xs text-slate-200 hover:bg-white/20 disabled:opacity-30"
          >
            ‹
          </button>
          <button
            type="button"
            disabled={!canMoveRight}
            aria-label={`Move ${service.name} later`}
            onClick={(event) => {
              event.preventDefault()
              event.stopPropagation()
              onMoveRight?.()
            }}
            className="rounded-md bg-white/10 px-2 py-0.5 text-xs text-slate-200 hover:bg-white/20 disabled:opacity-30"
          >
            ›
          </button>
        </div>
      )}
    </div>
  )
}
