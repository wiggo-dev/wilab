import { apiKeyAdapter } from './adapter'
import { getJson, trimBase } from './upstream-request'

type PiholeV6Summary = {
  queries?: {
    percent_blocked?: number
  }
}

type PiholeV5Summary = {
  ads_percentage_today?: number | string
}

export async function fetchPiholeGlance(
  serviceUrl: string,
  apiKey: string,
  fetchImpl: typeof fetch = fetch,
): Promise<string> {
  const base = trimBase(serviceUrl)
  const trimmedKey = apiKey.trim()

  try {
    const v6 = await getJson<PiholeV6Summary>(`${base}/api/stats/summary`, {
      headers: trimmedKey ? { 'X-FTL-SID': trimmedKey } : undefined,
      fetch: fetchImpl,
      label: 'Pi-hole',
    })
    if (typeof v6.queries?.percent_blocked === 'number') {
      return `${v6.queries.percent_blocked.toFixed(1)}% blocked`
    }
  } catch {
    // Fall back to Pi-hole v5 summaryRaw endpoint
  }

  const params = new URLSearchParams({ summaryRaw: '' })
  if (trimmedKey) params.set('auth', trimmedKey)
  const v5 = await getJson<PiholeV5Summary>(`${base}/admin/api.php?${params.toString()}`, {
    fetch: fetchImpl,
    label: 'Pi-hole',
  })
  const pct = Number(v5.ads_percentage_today)
  if (!Number.isFinite(pct)) {
    throw new Error('Pi-hole returned unexpected summary')
  }
  return `${pct.toFixed(1)}% blocked`
}

export const piholeAdapter = apiKeyAdapter('pihole', fetchPiholeGlance)
