'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { ChangeEvent } from 'react'
import type { CatalogEntry } from '@/lib/catalog/types'
import { catalogUrlUsesHostTemplate, substituteHostInUrl } from '@/lib/catalog/host-template'
import {
  configExportJson,
  parseConfigImport,
  summarizeConfigImport,
} from '@/lib/config/import'
import {
  addHostPreset,
  addSearchProvider,
  addService,
  createCustomService,
  createServiceFromCatalog,
  removeHostPreset,
  removeSearchProvider,
  removeService,
  reorderGrid,
  reorderPinned,
  setActiveSearchProvider,
  stepGrid,
  stepPinned,
  togglePin,
  updateHostPreset,
  updateSearchProvider,
  updateService,
} from '@/lib/config/mutations'
import type { Service, WilabConfig } from '@/lib/config/types'
import { createId } from '@/lib/id'
import { useConfigSession } from '@/hooks/useConfigSession'
import { useDisplayPreferences, type ThemePreset } from '@/hooks/useDisplayPreferences'
import { useLiveGlances } from '@/hooks/useLiveGlances'
import { useReorderDrag } from '@/hooks/useReorderDrag'
import { classifyGlanceAttention } from '@/lib/landing/glance-attention'
import { serviceHref } from '@/lib/landing/service-href'
import {
  allTags,
  buildSearchUrl,
  filterServicesByTileQuery,
  gridServices,
  pinnedServices,
  type TagMatchMode,
} from '@/lib/landing/view-model'
import { CatalogPicker } from './CatalogPicker'
import { CustomServiceForm } from './CustomServiceForm'
import { DisplayPreferencesDialog } from './DisplayPreferencesDialog'
import { HostPresetPicker } from './HostPresetPicker'
import { HostPresetsDialog } from './HostPresetsDialog'
import { Modal } from './Modal'
import { SearchProviderDialog } from './SearchProviderDialog'
import { ServiceForm } from './ServiceForm'
import { ServiceTile } from './ServiceTile'
import { TagChip } from './TagChip'

type DialogState =
  | { kind: 'none' }
  | { kind: 'edit'; id: string }
  | { kind: 'edit-new'; service: Service }
  | { kind: 'add' }
  | { kind: 'pick-host'; entry: CatalogEntry }
  | { kind: 'host-presets' }
  | { kind: 'custom' }
  | { kind: 'search-providers' }
  | { kind: 'display-preferences' }
  | { kind: 'glance-detail'; id: string }
  | { kind: 'confirm-delete'; id: string }
  | { kind: 'confirm-import'; config: WilabConfig }

type LandingPageProps = {
  config: WilabConfig
  catalog: CatalogEntry[]
}

const THEME_BG: Record<ThemePreset, string> = {
  midnight: 'bg-[#0b1220]',
  slate: 'bg-[#0f172a]',
  oled: 'bg-black',
}

function resolveServiceHref(service: Service, urlMode: 'local' | 'remote'): string {
  if (urlMode === 'local') {
    return service.url
  }
  return serviceHref(service)
}

export function LandingPage({ config: initialConfig, catalog }: LandingPageProps) {
  const {
    config: rawConfig,
    displayConfig: config,
    editMode,
    setEditMode,
    apply,
    saveError,
    retrySave,
    clearSaveError,
  } = useConfigSession(initialConfig)
  const { preferences, updatePreferences } = useDisplayPreferences()
  const glanceRefreshKey = config.services
    .map((service) => `${service.id}:${JSON.stringify(service.integration)}:${service.url}`)
    .join('|')
  const { glances, loaded, refreshing, lastUpdated, refresh } = useLiveGlances(glanceRefreshKey)

  const [activeTags, setActiveTags] = useState<string[]>([])
  const [tagMatchMode, setTagMatchMode] = useState<TagMatchMode>('or')
  const [issuesOnly, setIssuesOnly] = useState(false)
  const [searchQuery, setSearchQuery] = useState('')
  const [dialog, setDialog] = useState<DialogState>({ kind: 'none' })
  const [importError, setImportError] = useState<string | null>(null)
  const [undoSnapshot, setUndoSnapshot] = useState<{ label: string; config: WilabConfig } | null>(
    null,
  )
  const importInputRef = useRef<HTMLInputElement>(null)
  const searchInputRef = useRef<HTMLInputElement>(null)
  const undoTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  const pinnedDrag = useReorderDrag({
    zone: 'pinned',
    order: config.pinnedOrder,
    onCommit: (id, beforeId) =>
      void apply((current) => reorderPinned(current, id, beforeId), { debounce: true }),
  })
  const gridDrag = useReorderDrag({
    zone: 'grid',
    order: config.gridOrder,
    onCommit: (id, beforeId) =>
      void apply((current) => reorderGrid(current, id, beforeId), { debounce: true }),
  })

  const issueServiceIds = useMemo(() => {
    const ids = new Set<string>()
    if (!loaded) return ids
    for (const service of config.services) {
      const glance = glances[service.id]
      if (!glance) continue
      if (classifyGlanceAttention(glance) !== 'ok') {
        ids.add(service.id)
      }
    }
    return ids
  }, [config.services, glances, loaded])

  const hasRemoteUrls = useMemo(
    () => config.services.some((service) => Boolean(service.openUrl?.trim())),
    [config.services],
  )

  const tags = useMemo(() => allTags(config.services), [config.services])
  // Stable DOM order (committed). Visual reorder uses CSS `order` from the hook.
  const pinned = useMemo(() => {
    const base = filterServicesByTileQuery(
      pinnedServices(config.services, pinnedDrag.sourceOrder),
      searchQuery,
    )
    return issuesOnly ? base.filter((service) => issueServiceIds.has(service.id)) : base
  }, [config.services, issueServiceIds, issuesOnly, pinnedDrag.sourceOrder, searchQuery])

  const grid = useMemo(() => {
    const base = filterServicesByTileQuery(
      gridServices(config.services, gridDrag.sourceOrder, activeTags, tagMatchMode),
      searchQuery,
    )
    return issuesOnly ? base.filter((service) => issueServiceIds.has(service.id)) : base
  }, [
    activeTags,
    config.services,
    gridDrag.sourceOrder,
    issueServiceIds,
    issuesOnly,
    searchQuery,
    tagMatchMode,
  ])
  const tileQueryActive = searchQuery.trim().length > 0

  const editingService =
    dialog.kind === 'edit'
      ? config.services.find((service) => service.id === dialog.id)
      : dialog.kind === 'edit-new'
        ? dialog.service
        : null
  const editingIsNew = dialog.kind === 'edit-new'
  const deletingService =
    dialog.kind === 'confirm-delete'
      ? config.services.find((service) => service.id === dialog.id)
      : null
  const detailService =
    dialog.kind === 'glance-detail'
      ? config.services.find((service) => service.id === dialog.id)
      : null

  function toggleTag(tag: string) {
    setActiveTags((current) =>
      current.includes(tag) ? current.filter((entry) => entry !== tag) : [...current, tag],
    )
  }

  function submitSearch() {
    const provider = config.searchProviders.find((entry) => entry.id === config.activeSearchProviderId)
    if (!provider) return
    const url = buildSearchUrl(provider.template, searchQuery)
    if (!url) return
    window.open(url, '_blank', 'noopener')
  }

  function openTopMatch() {
    const top = pinned[0] ?? grid[0]
    if (!top) return
    const href = resolveServiceHref(top, preferences.urlMode)
    if (preferences.linkTarget === 'same-tab') {
      window.location.assign(href)
    } else {
      window.open(href, '_blank', 'noopener')
    }
  }

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (event.key !== '/' || event.metaKey || event.ctrlKey || event.altKey) return
      const target = event.target
      if (target instanceof HTMLElement) {
        const tag = target.tagName
        if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target.isContentEditable) {
          return
        }
      }
      event.preventDefault()
      searchInputRef.current?.focus()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [])

  useEffect(() => {
    return () => {
      if (undoTimerRef.current) clearTimeout(undoTimerRef.current)
    }
  }, [])

  function openCatalogServiceDraft(entry: CatalogEntry, host: string | null) {
    const service = createServiceFromCatalog(entry, createId())
    if (host) {
      service.url = substituteHostInUrl(service.url, host)
    }
    setDialog({ kind: 'edit-new', service })
  }

  function pickCatalogEntry(entry: CatalogEntry) {
    if (catalogUrlUsesHostTemplate(entry.defaultUrl) && rawConfig.hostPresets.length > 0) {
      setDialog({ kind: 'pick-host', entry })
      return
    }
    openCatalogServiceDraft(entry, null)
  }

  const closeDialog = useCallback(() => {
    setDialog({ kind: 'none' })
  }, [])

  const importSummary =
    dialog.kind === 'confirm-import' ? summarizeConfigImport(dialog.config) : null

  const dialogTitle =
    dialog.kind === 'add'
      ? 'Add a service'
      : dialog.kind === 'pick-host'
        ? 'Choose host'
        : dialog.kind === 'host-presets'
          ? 'Host presets'
          : dialog.kind === 'custom'
            ? 'Custom service'
            : dialog.kind === 'search-providers'
              ? 'Search providers'
              : dialog.kind === 'display-preferences'
                ? 'Display preferences'
                : dialog.kind === 'glance-detail' && detailService
                  ? `${detailService.name} status`
                  : dialog.kind === 'confirm-delete'
                    ? 'Remove service?'
                    : dialog.kind === 'confirm-import'
                      ? 'Import config?'
                      : dialog.kind === 'edit-new' && editingService
                        ? `Add ${editingService.name}`
                        : dialog.kind === 'edit' && editingService
                          ? `Edit ${editingService.name}`
                          : ''

  function exportConfig() {
    const blob = new Blob([configExportJson(rawConfig)], { type: 'application/json' })
    const href = URL.createObjectURL(blob)
    const anchor = document.createElement('a')
    anchor.href = href
    anchor.download = 'wilab-config.json'
    anchor.click()
    URL.revokeObjectURL(href)
  }

  async function onImportFileChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return

    const raw = await file.text()
    const result = parseConfigImport(raw)
    if (!result.ok) {
      setImportError(result.error)
      return
    }

    setImportError(null)
    setDialog({ kind: 'confirm-import', config: result.config })
  }

  async function confirmImport() {
    if (dialog.kind !== 'confirm-import') return
    await apply(() => dialog.config)
    setImportError(null)
    closeDialog()
  }

  function scheduleUndo(label: string, snapshot: WilabConfig) {
    if (undoTimerRef.current) clearTimeout(undoTimerRef.current)
    setUndoSnapshot({ label, config: snapshot })
    undoTimerRef.current = setTimeout(() => {
      setUndoSnapshot(null)
      undoTimerRef.current = null
    }, 8_000)
  }

  async function confirmDelete() {
    if (!deletingService) return
    const id = deletingService.id
    const name = deletingService.name
    const previous = rawConfig
    await apply((current) => removeService(current, id))
    scheduleUndo(`Removed ${name}`, previous)
    setDialog({ kind: 'none' })
  }

  async function handleUndo() {
    if (!undoSnapshot) return
    const restore = undoSnapshot.config
    setUndoSnapshot(null)
    if (undoTimerRef.current) {
      clearTimeout(undoTimerRef.current)
      undoTimerRef.current = null
    }
    await apply(() => restore)
  }

  const showPinnedSection = pinned.length > 0 || tileQueryActive || editMode
  const isCompact = preferences.density === 'compact'
  const openInSameTab = preferences.linkTarget === 'same-tab'
  const gridColsClass = isCompact
    ? 'grid-cols-3 gap-2 sm:grid-cols-5 md:grid-cols-6 lg:grid-cols-8'
    : 'grid-cols-2 gap-3 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-6'

  const detailGlance = detailService ? glances[detailService.id] : undefined

  return (
    <div
      className={`relative min-h-svh overflow-x-clip pb-36 text-slate-100 ${THEME_BG[preferences.theme]}`}
    >
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_top,_rgba(56,189,248,0.12),_transparent_55%)]" />
      <header
        role="banner"
        className="relative border-b border-white/10 pt-[env(safe-area-inset-top)]"
      >
        <div className="mx-auto flex max-w-5xl flex-wrap items-center gap-2 px-4 py-2.5 sm:flex-nowrap sm:gap-3 sm:px-6">
          <p className="shrink-0 text-sm tracking-[0.3em] text-sky-300/80 uppercase">
            {preferences.pageTitle}
          </p>
          <form
            className="order-last flex w-full min-w-0 items-center overflow-hidden rounded-full bg-white/10 ring-1 ring-white/15 focus-within:ring-sky-400/60 sm:order-none sm:w-auto sm:flex-1"
            onSubmit={(event) => {
              event.preventDefault()
              submitSearch()
            }}
          >
            <select
              className="max-w-[7.5rem] shrink-0 bg-transparent px-3 py-1.5 text-base outline-none sm:max-w-none sm:text-sm"
              value={config.activeSearchProviderId}
              onChange={(event) =>
                void apply((current) => setActiveSearchProvider(current, event.target.value))
              }
              aria-label="Search provider"
            >
              {config.searchProviders.map((provider) => (
                <option key={provider.id} value={provider.id} className="text-black">
                  {provider.name}
                </option>
              ))}
            </select>
            <input
              ref={searchInputRef}
              className="min-w-0 flex-1 bg-transparent px-2 py-1.5 text-base outline-none placeholder:text-slate-400 sm:text-sm"
              placeholder="Search web or filter tiles"
              value={searchQuery}
              onChange={(event) => setSearchQuery(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === 'Escape' && searchQuery) {
                  event.preventDefault()
                  setSearchQuery('')
                } else if (event.key === 'Enter' && (event.metaKey || event.ctrlKey)) {
                  event.preventDefault()
                  openTopMatch()
                }
              }}
              aria-label="Search query"
            />
            {searchQuery ? (
              <button
                type="button"
                aria-label="Clear search"
                onClick={() => setSearchQuery('')}
                className="mr-1.5 shrink-0 rounded-full px-2 py-0.5 text-xs text-slate-300 hover:bg-white/15 hover:text-white"
              >
                ✕
              </button>
            ) : (
              <kbd className="mr-2.5 hidden shrink-0 rounded border border-white/15 px-1.5 py-0.5 text-[10px] text-slate-400 sm:inline-block">
                /
              </kbd>
            )}
          </form>
          <div className="ml-auto flex shrink-0 items-center gap-1.5 sm:ml-0 sm:gap-2">
            {hasRemoteUrls && (
              <button
                type="button"
                aria-label="Toggle local or remote URLs"
                onClick={() =>
                  updatePreferences({
                    urlMode: preferences.urlMode === 'local' ? 'remote' : 'local',
                  })
                }
                className={`rounded-full px-2.5 py-1.5 text-xs ring-1 ${
                  preferences.urlMode === 'remote'
                    ? 'bg-sky-400/20 text-sky-200 ring-sky-400/50'
                    : 'bg-white/10 text-slate-300 ring-white/10 hover:bg-white/20'
                }`}
              >
                {preferences.urlMode === 'remote' ? 'Remote' : 'LAN'}
              </button>
            )}
            <button
              type="button"
              onClick={refresh}
              disabled={refreshing}
              aria-label="Refresh glances"
              title={
                lastUpdated
                  ? `Last updated ${new Date(lastUpdated).toLocaleTimeString()}`
                  : 'Refresh glances'
              }
              className="rounded-full bg-white/10 px-2.5 py-1.5 text-xs text-slate-200 hover:bg-white/20 disabled:opacity-50"
            >
              <span className={refreshing ? 'inline-block animate-spin' : 'inline-block'}>↻</span>
            </button>
            <button
              type="button"
              onClick={() => setDialog({ kind: 'display-preferences' })}
              aria-label="Display preferences"
              className="rounded-full bg-white/10 px-2.5 py-1.5 text-xs text-slate-200 hover:bg-white/20"
            >
              Display
            </button>
            <button
              type="button"
              onClick={() => setEditMode((current) => !current)}
              className={`shrink-0 rounded-full px-3.5 py-1.5 text-sm ${editMode ? 'bg-amber-400 text-black' : 'bg-white/10 hover:bg-white/20'}`}
            >
              {editMode ? 'Done' : 'Edit'}
            </button>
          </div>
        </div>
        {editMode && (
          <div className="mx-auto flex max-w-5xl flex-wrap items-center gap-2 border-t border-white/10 px-4 py-2 sm:px-6">
            <button
              type="button"
              className="shrink-0 rounded-full bg-white/10 px-3 py-1.5 text-xs hover:bg-white/20"
              onClick={() => setDialog({ kind: 'host-presets' })}
            >
              Host presets
            </button>
            <button
              type="button"
              className="shrink-0 rounded-full bg-white/10 px-3 py-1.5 text-xs hover:bg-white/20"
              onClick={() => setDialog({ kind: 'search-providers' })}
            >
              Search providers
            </button>
            <button
              type="button"
              className="shrink-0 rounded-full bg-white/10 px-3 py-1.5 text-xs hover:bg-white/20"
              onClick={exportConfig}
            >
              Export config
            </button>
            <button
              type="button"
              className="shrink-0 rounded-full bg-white/10 px-3 py-1.5 text-xs hover:bg-white/20"
              onClick={() => importInputRef.current?.click()}
            >
              Import config
            </button>
            <input
              ref={importInputRef}
              type="file"
              accept="application/json,.json"
              className="sr-only"
              aria-label="Import config file"
              onChange={(event) => void onImportFileChange(event)}
            />
          </div>
        )}
        {editMode && importError && (
          <p className="mx-auto max-w-5xl px-4 pb-2 text-sm text-rose-300 sm:px-6" role="alert">
            {importError}
          </p>
        )}
        {saveError && (
          <div
            role="alert"
            className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-2 px-4 pb-2 text-sm text-rose-300 sm:px-6"
          >
            <span>Could not save changes: {saveError}</span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                className="rounded-md bg-rose-500/20 px-2.5 py-1 text-xs text-rose-100 hover:bg-rose-500/30"
                onClick={() => void retrySave()}
              >
                Retry
              </button>
              <button
                type="button"
                className="rounded-md px-2 py-1 text-xs text-slate-300 hover:bg-white/10"
                onClick={clearSaveError}
              >
                Dismiss
              </button>
            </div>
          </div>
        )}
        <div className="mx-auto flex max-w-5xl flex-wrap items-center gap-1.5 px-4 pb-2 sm:px-6">
          <TagChip
            active={activeTags.length === 0 && !issuesOnly}
            onClick={() => {
              setActiveTags([])
              setIssuesOnly(false)
            }}
          >
            All
          </TagChip>
          {issueServiceIds.size > 0 && (
            <button
              type="button"
              aria-pressed={issuesOnly}
              onClick={() => setIssuesOnly((current) => !current)}
              className={`rounded-full px-2.5 py-0.5 text-xs ring-1 ${
                issuesOnly
                  ? 'bg-rose-400 text-black ring-rose-300'
                  : 'bg-rose-400/15 text-rose-200 ring-rose-400/40 hover:bg-rose-400/25'
              }`}
            >
              {issueServiceIds.size} {issueServiceIds.size === 1 ? 'issue' : 'issues'}
            </button>
          )}
          {tags.map((tag) => (
            <TagChip
              key={tag}
              tag={tag}
              active={activeTags.includes(tag)}
              onClick={() => toggleTag(tag)}
            >
              {tag}
            </TagChip>
          ))}
          {activeTags.length > 0 && (
            <>
              <span className="ml-1 text-[10px] tracking-wide text-slate-500 uppercase">
                {activeTags.length} selected
              </span>
              <div
                className="ml-1 flex overflow-hidden rounded-full text-[10px] ring-1 ring-white/15"
                role="group"
                aria-label="Tag match mode"
              >
                <button
                  type="button"
                  className={`px-2 py-0.5 ${tagMatchMode === 'or' ? 'bg-white text-black' : 'bg-white/10 text-slate-300 hover:bg-white/20'}`}
                  aria-pressed={tagMatchMode === 'or'}
                  onClick={() => setTagMatchMode('or')}
                >
                  Any
                </button>
                <button
                  type="button"
                  className={`px-2 py-0.5 ${tagMatchMode === 'and' ? 'bg-white text-black' : 'bg-white/10 text-slate-300 hover:bg-white/20'}`}
                  aria-pressed={tagMatchMode === 'and'}
                  onClick={() => setTagMatchMode('and')}
                >
                  All tags
                </button>
              </div>
            </>
          )}
        </div>
      </header>

      <main className="relative mx-auto max-w-5xl px-4 pt-5 sm:px-6">
        {showPinnedSection && (
          <section className="mb-5">
            <h2 className="mb-2 text-xs tracking-[0.25em] text-sky-200/70 uppercase">Pinned</h2>
            <div className="-mx-1 flex flex-nowrap gap-2 overflow-x-auto px-1 py-1 sm:mx-0 sm:flex-wrap sm:overflow-visible sm:p-0">
              {pinned.map((service, index) => (
                <div
                  key={service.id}
                  className="shrink-0"
                  style={{ order: pinnedDrag.visualIndex(service.id) }}
                >
                  <ServiceTile
                    service={service}
                    href={resolveServiceHref(service, preferences.urlMode)}
                    openInSameTab={openInSameTab}
                    compact
                    zone="pinned"
                    activeTags={activeTags}
                    editMode={editMode}
                    pinned
                    isDragging={pinnedDrag.isDragging(service.id)}
                    isDropTarget={pinnedDrag.isDropTarget(service.id)}
                    canMoveLeft={index > 0}
                    canMoveRight={index < pinned.length - 1}
                    onTagClick={toggleTag}
                    onGlanceClick={() => setDialog({ kind: 'glance-detail', id: service.id })}
                    onEdit={() => setDialog({ kind: 'edit', id: service.id })}
                    onTogglePin={() => void apply((current) => togglePin(current, service.id))}
                    onDelete={() => setDialog({ kind: 'confirm-delete', id: service.id })}
                    onMoveLeft={() =>
                      void apply((current) => stepPinned(current, service.id, -1), {
                        debounce: true,
                      })
                    }
                    onMoveRight={() =>
                      void apply((current) => stepPinned(current, service.id, 1), {
                        debounce: true,
                      })
                    }
                    onDragBegin={(_zone, id) => pinnedDrag.begin(id)}
                    onDragHover={(_zone, id) => pinnedDrag.hover(id)}
                    onDragEnd={pinnedDrag.end}
                    onDropCommit={pinnedDrag.dropCommit}
                    glance={loaded ? glances[service.id] : undefined}
                  />
                </div>
              ))}
              {pinned.length === 0 && (tileQueryActive || issuesOnly) && (
                <p className="text-sm text-slate-400">No services match</p>
              )}
              {pinned.length === 0 && !tileQueryActive && !issuesOnly && editMode && (
                <p className="text-xs text-slate-400">
                  Tap ★ on any service below to pin it here.
                </p>
              )}
            </div>
          </section>
        )}
        <section>
          <h2 className="mb-2 text-xs tracking-[0.25em] text-sky-200/70 uppercase">Main grid</h2>
          <div className={`grid ${gridColsClass}`}>
            {grid.map((service, index) => (
              <div
                key={service.id}
                className="min-w-0"
                style={{ order: gridDrag.visualIndex(service.id) }}
              >
                <ServiceTile
                  service={service}
                  href={resolveServiceHref(service, preferences.urlMode)}
                  openInSameTab={openInSameTab}
                  dense={isCompact}
                  zone="grid"
                  activeTags={activeTags}
                  editMode={editMode}
                  pinned={config.pinnedOrder.includes(service.id)}
                  isDragging={gridDrag.isDragging(service.id)}
                  isDropTarget={gridDrag.isDropTarget(service.id)}
                  canMoveLeft={index > 0}
                  canMoveRight={index < grid.length - 1}
                  onTagClick={toggleTag}
                  onGlanceClick={() => setDialog({ kind: 'glance-detail', id: service.id })}
                  onEdit={() => setDialog({ kind: 'edit', id: service.id })}
                  onTogglePin={() => void apply((current) => togglePin(current, service.id))}
                  onDelete={() => setDialog({ kind: 'confirm-delete', id: service.id })}
                  onMoveLeft={() =>
                    void apply((current) => stepGrid(current, service.id, -1), { debounce: true })
                  }
                  onMoveRight={() =>
                    void apply((current) => stepGrid(current, service.id, 1), { debounce: true })
                  }
                  onDragBegin={(_zone, id) => gridDrag.begin(id)}
                  onDragHover={(_zone, id) => gridDrag.hover(id)}
                  onDragEnd={gridDrag.end}
                  onDropCommit={gridDrag.dropCommit}
                  glance={loaded ? glances[service.id] : undefined}
                />
              </div>
            ))}
            {editMode && (
              <button
                type="button"
                aria-label="Add service"
                onClick={() => setDialog({ kind: 'add' })}
                style={{ order: 10_000 }}
                className={`flex flex-col items-center justify-center rounded-2xl border border-dashed border-white/25 text-slate-400 hover:bg-white/5 ${
                  isCompact ? 'min-h-[6.75rem]' : 'min-h-[7.75rem] sm:aspect-square'
                }`}
              >
                <span className="text-3xl">+</span>
                <span className="text-xs">Add</span>
              </button>
            )}
            {grid.length === 0 && (tileQueryActive || activeTags.length > 0 || issuesOnly) && (
              <p className="col-span-full text-sm text-slate-400" style={{ order: 9_000 }}>
                No services match
              </p>
            )}
          </div>
        </section>
      </main>

      {undoSnapshot && (
        <div
          role="status"
          className="fixed right-4 bottom-4 left-4 z-30 mx-auto flex max-w-md items-center justify-between gap-3 rounded-xl bg-[#152038] px-4 py-3 text-sm shadow-lg ring-1 ring-white/15"
        >
          <span className="truncate text-slate-200">{undoSnapshot.label}</span>
          <button
            type="button"
            onClick={() => void handleUndo()}
            className="shrink-0 rounded-lg bg-sky-400 px-3 py-1 text-xs font-medium text-black hover:bg-sky-300"
          >
            Undo
          </button>
        </div>
      )}

      {dialog.kind !== 'none' && dialogTitle && (
        <Modal title={dialogTitle} onClose={closeDialog}>
          {dialog.kind === 'add' && (
            <CatalogPicker
              catalog={catalog}
              services={config.services}
              onPick={pickCatalogEntry}
              onCustom={() => setDialog({ kind: 'custom' })}
            />
          )}

          {dialog.kind === 'pick-host' && (
            <HostPresetPicker
              entry={dialog.entry}
              presets={rawConfig.hostPresets}
              onPick={(host) => openCatalogServiceDraft(dialog.entry, host)}
              onManual={() => openCatalogServiceDraft(dialog.entry, null)}
              onBack={() => setDialog({ kind: 'add' })}
            />
          )}

          {(dialog.kind === 'edit' || dialog.kind === 'edit-new') && editingService && (
            <ServiceForm
              key={editingService.id}
              service={editingService}
              hostPresets={rawConfig.hostPresets}
              removeLabel={editingIsNew ? 'Cancel' : 'Remove'}
              onSave={async (patch) => {
                if (editingIsNew) {
                  await apply((current) =>
                    addService(current, { ...editingService, ...patch }),
                  )
                } else {
                  await apply((current) => updateService(current, editingService.id, patch))
                }
                closeDialog()
              }}
              onRemove={async () => {
                if (!editingIsNew) {
                  const previous = rawConfig
                  await apply((current) => removeService(current, editingService.id))
                  scheduleUndo(`Removed ${editingService.name}`, previous)
                }
                closeDialog()
              }}
            />
          )}

          {dialog.kind === 'confirm-delete' && deletingService && (
            <>
              <p className="text-sm text-slate-300">
                Remove <span className="font-medium text-white">{deletingService.name}</span> from
                your landing page?
              </p>
              <div className="mt-5 flex justify-end gap-2">
                <button
                  type="button"
                  className="rounded-lg px-3 py-1.5 text-sm text-slate-300 hover:bg-white/10"
                  onClick={closeDialog}
                >
                  Cancel
                </button>
                <button
                  type="button"
                  className="rounded-lg bg-rose-500 px-3 py-1.5 text-sm text-white hover:bg-rose-400"
                  onClick={() => void confirmDelete()}
                >
                  Remove
                </button>
              </div>
            </>
          )}

          {dialog.kind === 'confirm-import' && importSummary && (
            <>
              <p className="text-sm text-slate-300">
                This replaces your current config with{' '}
                <span className="font-medium text-white">
                  {importSummary.serviceCount}{' '}
                  {importSummary.serviceCount === 1 ? 'service' : 'services'}
                </span>
                {importSummary.pinnedCount > 0
                  ? ` (${importSummary.pinnedCount} pinned)`
                  : ''}
                {' '}and {importSummary.searchProviderCount} search{' '}
                {importSummary.searchProviderCount === 1 ? 'provider' : 'providers'}.
              </p>
              <p className="mt-3 text-sm text-amber-200/90">
                Exported configs contain secrets (API keys and passwords). Treat the file as
                confidential.
              </p>
              <div className="mt-5 flex justify-end gap-2">
                <button
                  type="button"
                  className="rounded-lg px-3 py-1.5 text-sm text-slate-300 hover:bg-white/10"
                  onClick={closeDialog}
                >
                  Cancel
                </button>
                <button
                  type="button"
                  className="rounded-lg bg-amber-400 px-3 py-1.5 text-sm text-black hover:bg-amber-300"
                  onClick={() => void confirmImport()}
                >
                  Replace config
                </button>
              </div>
            </>
          )}

          {dialog.kind === 'custom' && (
            <CustomServiceForm
              onSave={async (input) => {
                await apply((current) =>
                  addService(
                    current,
                    createCustomService({
                      id: createId(),
                      ...input,
                    }),
                  ),
                )
                closeDialog()
              }}
            />
          )}

          {dialog.kind === 'host-presets' && (
            <HostPresetsDialog
              presets={rawConfig.hostPresets}
              onAdd={(host) => apply((current) => addHostPreset(current, host))}
              onUpdate={(index, host) => apply((current) => updateHostPreset(current, index, host))}
              onRemove={(index) => apply((current) => removeHostPreset(current, index))}
            />
          )}

          {dialog.kind === 'search-providers' && (
            <SearchProviderDialog
              providers={config.searchProviders}
              activeProviderId={config.activeSearchProviderId}
              onSave={(id, patch) =>
                apply((current) => updateSearchProvider(current, id, patch))
              }
              onAdd={(provider) => apply((current) => addSearchProvider(current, provider))}
              onRemove={(id) => apply((current) => removeSearchProvider(current, id))}
              onSetActive={(id) => apply((current) => setActiveSearchProvider(current, id))}
            />
          )}

          {dialog.kind === 'display-preferences' && (
            <DisplayPreferencesDialog
              preferences={preferences}
              onChange={updatePreferences}
            />
          )}

          {dialog.kind === 'glance-detail' && detailService && (
            <div className="flex flex-col gap-3 text-sm">
              <div className="rounded-xl bg-white/5 p-3">
                <p className="text-xs tracking-wide text-slate-400 uppercase">Current glance</p>
                <p className="mt-1 break-words text-base font-medium text-white">
                  {detailGlance?.text ?? 'No glance data yet'}
                </p>
                {detailGlance && (
                  <div className="mt-2 flex flex-wrap gap-3 text-xs text-slate-400">
                    <span>Status: {detailGlance.status}</span>
                    {detailGlance.latencyMs !== undefined && (
                      <span>Latency: {detailGlance.latencyMs} ms</span>
                    )}
                    {detailGlance.checkedAt !== undefined && (
                      <span>Checked: {new Date(detailGlance.checkedAt).toLocaleTimeString()}</span>
                    )}
                  </div>
                )}
              </div>
              <div className="flex items-center justify-between gap-2">
                <a
                  href={resolveServiceHref(detailService, preferences.urlMode)}
                  target={openInSameTab ? undefined : '_blank'}
                  rel={openInSameTab ? undefined : 'noopener noreferrer'}
                  className="rounded-lg bg-white/10 px-3 py-1.5 text-sm text-sky-200 hover:bg-white/20"
                >
                  Open service
                </a>
                <button
                  type="button"
                  disabled={refreshing}
                  onClick={refresh}
                  className="rounded-lg bg-sky-400 px-3 py-1.5 text-sm font-medium text-black hover:bg-sky-300 disabled:opacity-50"
                >
                  {refreshing ? 'Refreshing…' : 'Refresh now'}
                </button>
              </div>
            </div>
          )}
        </Modal>
      )}
    </div>
  )
}
