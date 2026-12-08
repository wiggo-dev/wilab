import { apiKeyAdapter } from './adapter'
import { getJson, trimBase } from './upstream-request'

type PaperlessDocumentsResponse = {
  count?: number
}

export async function fetchPaperlessGlance(
  serviceUrl: string,
  apiKey: string,
  fetchImpl: typeof fetch = fetch,
): Promise<string> {
  const base = trimBase(serviceUrl)
  const token = apiKey.trim()
  const auth = token.startsWith('Token ') ? token : `Token ${token}`

  const body = await getJson<PaperlessDocumentsResponse>(`${base}/api/documents/?page_size=1`, {
    headers: { Authorization: auth },
    fetch: fetchImpl,
    label: 'Paperless-ngx',
  })

  if (typeof body.count !== 'number') {
    throw new Error('Paperless-ngx returned unexpected response')
  }

  return `${body.count.toLocaleString('en-US')} ${body.count === 1 ? 'doc' : 'docs'}`
}

export const paperlessNgxAdapter = apiKeyAdapter('paperless-ngx', fetchPaperlessGlance)
