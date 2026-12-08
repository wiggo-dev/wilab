import { apiKeyAdapter } from './adapter'
import { getJson, trimBase } from './upstream-request'

type TrueNasPool = {
  healthy?: boolean
  status?: string
}

export async function fetchTrueNasGlance(
  serviceUrl: string,
  apiKey: string,
  fetchImpl: typeof fetch = fetch,
): Promise<string> {
  const base = trimBase(serviceUrl)
  const token = apiKey.trim()
  const auth = token.startsWith('Bearer ') ? token : `Bearer ${token}`

  const pools = await getJson<TrueNasPool[]>(`${base}/api/v2.0/pool`, {
    headers: { Authorization: auth },
    fetch: fetchImpl,
    label: 'TrueNAS',
  })

  if (!Array.isArray(pools)) {
    throw new Error('TrueNAS returned unexpected pool list')
  }

  const healthy = pools.filter(
    (pool) => pool.healthy !== false && (!pool.status || pool.status === 'ONLINE'),
  ).length
  if (pools.length === 0) return '0 pools'
  if (healthy < pools.length) {
    return `${healthy}/${pools.length} pools unhealthy`
  }
  return `${healthy}/${pools.length} pools`
}

export const trueNasAdapter = apiKeyAdapter('truenas', fetchTrueNasGlance)
