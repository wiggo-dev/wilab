'use client'

import { useCallback, useEffect, useState } from 'react'

export type TileDensity = 'comfortable' | 'compact'
export type ThemePreset = 'midnight' | 'slate' | 'oled'
export type LinkTargetMode = 'new-tab' | 'same-tab'
export type UrlMode = 'local' | 'remote'

export type DisplayPreferences = {
  density: TileDensity
  theme: ThemePreset
  linkTarget: LinkTargetMode
  urlMode: UrlMode
  pageTitle: string
}

export const DEFAULT_DISPLAY_PREFERENCES: DisplayPreferences = {
  density: 'comfortable',
  theme: 'midnight',
  linkTarget: 'new-tab',
  urlMode: 'remote',
  pageTitle: 'wilab',
}

const STORAGE_KEY = 'wilab:display-preferences'

function parsePreferences(raw: string | null): DisplayPreferences {
  if (!raw) return DEFAULT_DISPLAY_PREFERENCES
  try {
    const parsed = JSON.parse(raw) as Partial<DisplayPreferences>
    return {
      density: parsed.density === 'compact' ? 'compact' : 'comfortable',
      theme: parsed.theme === 'slate' || parsed.theme === 'oled' ? parsed.theme : 'midnight',
      linkTarget: parsed.linkTarget === 'same-tab' ? 'same-tab' : 'new-tab',
      urlMode: parsed.urlMode === 'local' ? 'local' : 'remote',
      pageTitle:
        typeof parsed.pageTitle === 'string' && parsed.pageTitle.trim()
          ? parsed.pageTitle.trim()
          : 'wilab',
    }
  } catch {
    return DEFAULT_DISPLAY_PREFERENCES
  }
}

export function useDisplayPreferences() {
  const [preferences, setPreferences] = useState<DisplayPreferences>(DEFAULT_DISPLAY_PREFERENCES)

  useEffect(() => {
    try {
      setPreferences(parsePreferences(window.localStorage.getItem(STORAGE_KEY)))
    } catch {
      // ignore storage access errors
    }
  }, [])

  const updatePreferences = useCallback((patch: Partial<DisplayPreferences>) => {
    setPreferences((current) => {
      const next: DisplayPreferences = {
        ...current,
        ...patch,
        pageTitle:
          patch.pageTitle !== undefined
            ? patch.pageTitle.trim() || 'wilab'
            : current.pageTitle,
      }
      try {
        window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next))
      } catch {
        // ignore storage access errors
      }
      return next
    })
  }, [])

  return { preferences, updatePreferences }
}
