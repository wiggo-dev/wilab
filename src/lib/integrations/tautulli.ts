import { apiKeyAdapter } from './adapter'
import { getJson, trimBase } from './upstream-request'

type TautulliActivityResponse = {
  response?: {
    result?: string
    data?: {
      stream_count?: string | number
    }
  }
}

export async function fetchTautulliGlance(
  serviceUrl: string,
  apiKey: string,
  fetchImpl: typeof fetch = fetch,
): Promise<string> {
  const base = trimBase(serviceUrl)
  const params = new URLSearchParams({
    apikey: apiKey.trim(),
    cmd: 'get_activity',
  })

  const body = await getJson<TautulliActivityResponse>(`${base}/api/v2?${params.toString()}`, {
    fetch: fetchImpl,
    label: 'Tautulli',
  })

  if (body.response?.result && body.response.result !== 'success') {
    throw new Error('Tautulli API error')
  }

  const count = Number(body.response?.data?.stream_count ?? 0)
  if (!Number.isFinite(count) || count <= 0) return 'Idle'
  return `${count} ${count === 1 ? 'stream' : 'streams'}`
}

export const tautulliAdapter = apiKeyAdapter('tautulli', fetchTautulliGlance)
