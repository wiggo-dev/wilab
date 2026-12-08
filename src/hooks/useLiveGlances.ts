'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import type { GlanceResult } from '@/lib/integrations/types'

const POLL_INTERVAL_MS = 30_000

export function useLiveGlances(refreshKey = '') {
  const [glances, setGlances] = useState<Record<string, GlanceResult>>({})
  const [loaded, setLoaded] = useState(false)
  const [refreshing, setRefreshing] = useState(false)
  const [lastUpdated, setLastUpdated] = useState<number | null>(null)
  const mountedRef = useRef(true)

  const fetchLive = useCallback(async (force = false) => {
    if (force) setRefreshing(true)
    try {
      const response = await fetch(force ? '/api/live?force=1' : '/api/live')
      if (!response.ok) return
      const body = (await response.json()) as { services: Record<string, GlanceResult> }
      if (mountedRef.current) {
        setGlances(body.services)
        setLoaded(true)
        setLastUpdated(Date.now())
      }
    } catch {
      // keep last known glances
    } finally {
      if (mountedRef.current && force) {
        setRefreshing(false)
      }
    }
  }, [])

  useEffect(() => {
    mountedRef.current = true
    void fetchLive(false)

    const timer = setInterval(() => {
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return
      void fetchLive(false)
    }, POLL_INTERVAL_MS)

    function onVisibilityChange() {
      if (document.visibilityState === 'visible') {
        void fetchLive(false)
      }
    }

    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', onVisibilityChange)
    }

    return () => {
      mountedRef.current = false
      clearInterval(timer)
      if (typeof document !== 'undefined') {
        document.removeEventListener('visibilitychange', onVisibilityChange)
      }
    }
  }, [fetchLive, refreshKey])

  const refresh = useCallback(() => {
    void fetchLive(true)
  }, [fetchLive])

  return { glances, loaded, refreshing, lastUpdated, refresh }
}
