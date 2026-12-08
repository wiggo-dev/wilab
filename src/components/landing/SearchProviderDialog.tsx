'use client'

import { useState } from 'react'
import type { SearchProvider } from '@/lib/config/types'
import { createId } from '@/lib/id'

function validateProvider(name: string, template: string): string | null {
  if (!name.trim()) return 'Name is required.'
  if (!template.trim() || !template.includes('{q}')) {
    return 'URL template must include {q}.'
  }
  return null
}

export function SearchProviderDialog({
  providers,
  activeProviderId,
  onSave,
  onAdd,
  onRemove,
  onSetActive,
}: {
  providers: SearchProvider[]
  activeProviderId: string
  onSave: (id: string, patch: Partial<Pick<SearchProvider, 'name' | 'template'>>) => void | Promise<void>
  onAdd: (provider: SearchProvider) => void | Promise<void>
  onRemove?: (id: string) => void | Promise<void>
  onSetActive: (id: string) => void | Promise<void>
}) {
  const [drafts, setDrafts] = useState<Record<string, SearchProvider>>(() =>
    Object.fromEntries(providers.map((provider) => [provider.id, { ...provider }])),
  )
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [newName, setNewName] = useState('')
  const [newTemplate, setNewTemplate] = useState('https://search.example?q={q}')
  const [newError, setNewError] = useState<string | null>(null)

  return (
    <div className="flex flex-col gap-4">
      {providers.map((provider) => {
        const draft = drafts[provider.id] ?? provider
        const error = errors[provider.id]
        return (
          <div key={provider.id} className="rounded-xl bg-white/5 p-3">
            <div className="mb-2 flex items-center justify-between gap-2">
              <span className="min-w-0 truncate text-sm font-medium">{provider.id}</span>
              <label className="flex shrink-0 items-center gap-2 text-xs text-slate-300">
                <input
                  type="radio"
                  name="active-provider"
                  checked={activeProviderId === provider.id}
                  onChange={() => void onSetActive(provider.id)}
                />
                Active
              </label>
            </div>
            <input
              className="mb-2 w-full rounded-lg bg-white/10 px-3 py-2 text-base sm:text-sm"
              value={draft.name}
              onChange={(event) =>
                setDrafts((current) => ({
                  ...current,
                  [provider.id]: { ...draft, name: event.target.value },
                }))
              }
            />
            <input
              className="w-full rounded-lg bg-white/10 px-3 py-2 text-base sm:text-sm"
              value={draft.template}
              onChange={(event) =>
                setDrafts((current) => ({
                  ...current,
                  [provider.id]: { ...draft, template: event.target.value },
                }))
              }
            />
            {error && (
              <p className="mt-1.5 text-xs text-rose-300" role="alert">
                {error}
              </p>
            )}
            <div className="mt-2 flex items-center justify-between gap-2">
              <button
                type="button"
                className="rounded-lg bg-white/10 px-3 py-1.5 text-xs hover:bg-white/20"
                onClick={() => {
                  const validation = validateProvider(draft.name, draft.template)
                  if (validation) {
                    setErrors((current) => ({ ...current, [provider.id]: validation }))
                    return
                  }
                  setErrors((current) => {
                    const next = { ...current }
                    delete next[provider.id]
                    return next
                  })
                  void onSave(provider.id, {
                    name: draft.name.trim(),
                    template: draft.template.trim(),
                  })
                }}
              >
                Save provider
              </button>
              {onRemove && providers.length > 1 && (
                <button
                  type="button"
                  className="rounded-lg px-2.5 py-1.5 text-xs text-rose-300 hover:bg-white/10"
                  onClick={() => void onRemove(provider.id)}
                >
                  Delete
                </button>
              )}
            </div>
          </div>
        )
      })}

      <div className="rounded-xl border border-dashed border-white/20 p-3">
        <p className="mb-2 text-sm text-slate-300">Add custom provider</p>
        <input
          className="mb-2 w-full rounded-lg bg-white/10 px-3 py-2 text-base sm:text-sm"
          placeholder="Name"
          value={newName}
          onChange={(event) => {
            setNewName(event.target.value)
            setNewError(null)
          }}
        />
        <input
          className="mb-2 w-full rounded-lg bg-white/10 px-3 py-2 text-base sm:text-sm"
          placeholder="URL template with {q}"
          value={newTemplate}
          onChange={(event) => {
            setNewTemplate(event.target.value)
            setNewError(null)
          }}
        />
        {newError && (
          <p className="mb-2 text-xs text-rose-300" role="alert">
            {newError}
          </p>
        )}
        <button
          type="button"
          className="rounded-lg bg-sky-400 px-3 py-1.5 text-sm text-black disabled:opacity-50"
          onClick={() => {
            const validation = validateProvider(newName, newTemplate)
            if (validation) {
              setNewError(validation)
              return
            }
            const id = `custom-${createId().slice(0, 8)}`
            void onAdd({ id, name: newName.trim(), template: newTemplate.trim() })
            setNewName('')
            setNewError(null)
          }}
        >
          Add provider
        </button>
      </div>
    </div>
  )
}
