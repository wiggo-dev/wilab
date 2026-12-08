'use client'

import type {
  DisplayPreferences,
  LinkTargetMode,
  ThemePreset,
  TileDensity,
  UrlMode,
} from '@/hooks/useDisplayPreferences'

export function DisplayPreferencesDialog({
  preferences,
  onChange,
}: {
  preferences: DisplayPreferences
  onChange: (patch: Partial<DisplayPreferences>) => void
}) {
  return (
    <div className="flex flex-col gap-4">
      <p className="text-xs text-slate-400">
        Stored locally on this device so mobile and desktop can use different layouts.
      </p>

      <label className="text-sm">
        Page title
        <input
          className="mt-1 w-full rounded-lg bg-white/10 px-3 py-2 text-base sm:text-sm"
          value={preferences.pageTitle}
          onChange={(event) => onChange({ pageTitle: event.target.value })}
          placeholder="wilab"
        />
      </label>

      <div>
        <span className="text-sm">Tile density</span>
        <div className="mt-1.5 grid grid-cols-2 gap-2">
          {(
            [
              ['comfortable', 'Comfortable'],
              ['compact', 'Compact'],
            ] as [TileDensity, string][]
          ).map(([value, label]) => (
            <button
              key={value}
              type="button"
              aria-pressed={preferences.density === value}
              onClick={() => onChange({ density: value })}
              className={`rounded-xl px-3 py-2 text-sm ring-1 ${
                preferences.density === value
                  ? 'bg-sky-400/20 text-sky-100 ring-sky-400/60'
                  : 'bg-white/5 text-slate-300 ring-white/10 hover:bg-white/10'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      <div>
        <span className="text-sm">Theme</span>
        <div className="mt-1.5 grid grid-cols-3 gap-2">
          {(
            [
              ['midnight', 'Midnight'],
              ['slate', 'Slate'],
              ['oled', 'OLED'],
            ] as [ThemePreset, string][]
          ).map(([value, label]) => (
            <button
              key={value}
              type="button"
              aria-pressed={preferences.theme === value}
              onClick={() => onChange({ theme: value })}
              className={`rounded-xl px-3 py-2 text-sm ring-1 ${
                preferences.theme === value
                  ? 'bg-sky-400/20 text-sky-100 ring-sky-400/60'
                  : 'bg-white/5 text-slate-300 ring-white/10 hover:bg-white/10'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      <div>
        <span className="text-sm">Open service links</span>
        <div className="mt-1.5 grid grid-cols-2 gap-2">
          {(
            [
              ['new-tab', 'New tab'],
              ['same-tab', 'Same tab'],
            ] as [LinkTargetMode, string][]
          ).map(([value, label]) => (
            <button
              key={value}
              type="button"
              aria-pressed={preferences.linkTarget === value}
              onClick={() => onChange({ linkTarget: value })}
              className={`rounded-xl px-3 py-2 text-sm ring-1 ${
                preferences.linkTarget === value
                  ? 'bg-sky-400/20 text-sky-100 ring-sky-400/60'
                  : 'bg-white/5 text-slate-300 ring-white/10 hover:bg-white/10'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      <div>
        <span className="text-sm">Service URL mode</span>
        <div className="mt-1.5 grid grid-cols-2 gap-2">
          {(
            [
              ['local', 'Local (LAN)'],
              ['remote', 'Remote'],
            ] as [UrlMode, string][]
          ).map(([value, label]) => (
            <button
              key={value}
              type="button"
              aria-pressed={preferences.urlMode === value}
              onClick={() => onChange({ urlMode: value })}
              className={`rounded-xl px-3 py-2 text-sm ring-1 ${
                preferences.urlMode === value
                  ? 'bg-sky-400/20 text-sky-100 ring-sky-400/60'
                  : 'bg-white/5 text-slate-300 ring-white/10 hover:bg-white/10'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>
    </div>
  )
}
