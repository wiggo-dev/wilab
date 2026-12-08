'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { CONFIG_FLUSH_DEBOUNCE_MS, persistConfig } from '@/lib/config/persist'
import type { WilabConfig } from '@/lib/config/types'
import { resolveConfigForDisplay } from '@/lib/landing/resolve-services'

export type ConfigUpdater = (config: WilabConfig) => WilabConfig

export type ApplyOptions = {
  debounce?: boolean
}

export function useConfigSession(initialConfig: WilabConfig) {
  const [config, setConfig] = useState(initialConfig)
  const [editMode, setEditMode] = useState(false)
  const [saveError, setSaveError] = useState<string | null>(null)
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const configRef = useRef(config)

  useEffect(() => {
    configRef.current = config
  }, [config])

  const displayConfig = useMemo(() => resolveConfigForDisplay(config), [config])

  const save = useCallback(async (next: WilabConfig) => {
    try {
      await persistConfig(next)
      setSaveError(null)
    } catch (error) {
      setSaveError(error instanceof Error ? error.message : 'Could not save config')
    }
  }, [])

  const flushImmediate = useCallback(
    async (next: WilabConfig) => {
      if (debounceRef.current) {
        clearTimeout(debounceRef.current)
        debounceRef.current = null
      }
      setConfig(next)
      await save(next)
    },
    [save],
  )

  const flushDebounced = useCallback(
    (next: WilabConfig) => {
      setConfig(next)
      if (debounceRef.current) clearTimeout(debounceRef.current)
      debounceRef.current = setTimeout(() => {
        debounceRef.current = null
        void save(next)
      }, CONFIG_FLUSH_DEBOUNCE_MS)
    },
    [save],
  )

  useEffect(
    () => () => {
      if (debounceRef.current) clearTimeout(debounceRef.current)
    },
    [],
  )

  const apply = useCallback(
    async (updater: ConfigUpdater, options?: ApplyOptions) => {
      const next = updater(configRef.current)
      if (options?.debounce) {
        flushDebounced(next)
      } else {
        await flushImmediate(next)
      }
    },
    [flushDebounced, flushImmediate],
  )

  const retrySave = useCallback(async () => {
    await save(configRef.current)
  }, [save])

  const clearSaveError = useCallback(() => {
    setSaveError(null)
  }, [])

  return {
    config,
    displayConfig,
    editMode,
    setEditMode,
    apply,
    saveError,
    retrySave,
    clearSaveError,
  }
}
