import type { IntegrationAdapter } from './adapter'
import { healthCheckUrl } from './http-health'
import { isJsonGlanceIntegration } from './types'
import { getJson } from './upstream-request'

export function extractJsonPath(data: unknown, jsonPath: string): unknown {
  const segments = jsonPath
    .trim()
    .replace(/^\$\.?/, '')
    .split('.')
    .filter(Boolean)

  let current: unknown = data
  for (const segment of segments) {
    if (current == null || typeof current !== 'object') return undefined
    if (Array.isArray(current)) {
      const index = Number(segment)
      if (!Number.isInteger(index) || index < 0 || index >= current.length) return undefined
      current = current[index]
    } else {
      current = (current as Record<string, unknown>)[segment]
    }
  }
  return current
}

export function formatJsonGlanceValue(value: unknown, label?: string): string {
  if (value === undefined || value === null) {
    throw new Error('JSON path did not resolve to a value')
  }
  const rendered =
    typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean'
      ? String(value)
      : Array.isArray(value)
        ? String(value.length)
        : JSON.stringify(value)

  const trimmedLabel = label?.trim()
  if (!trimmedLabel) return rendered
  return trimmedLabel.includes('{value}')
    ? trimmedLabel.replaceAll('{value}', rendered)
    : `${rendered} ${trimmedLabel}`
}

export async function fetchJsonGlance(
  serviceUrl: string,
  options: { path: string; jsonPath: string; label?: string; authHeader?: string },
  fetchImpl: typeof fetch = fetch,
): Promise<string> {
  const targetUrl = healthCheckUrl(serviceUrl, options.path)
  const headers: Record<string, string> = { Accept: 'application/json' }
  const auth = options.authHeader?.trim()
  if (auth) {
    const colon = auth.indexOf(':')
    if (colon > 0 && !auth.startsWith('Bearer ') && !auth.startsWith('Basic ') && !auth.startsWith('Token ')) {
      headers[auth.slice(0, colon).trim()] = auth.slice(colon + 1).trim()
    } else {
      headers.Authorization = auth
    }
  }

  const data = await getJson<unknown>(targetUrl, {
    headers,
    fetch: fetchImpl,
    label: 'JSON glance',
  })
  const extracted = extractJsonPath(data, options.jsonPath)
  return formatJsonGlanceValue(extracted, options.label)
}

export const jsonGlanceAdapter: IntegrationAdapter = {
  kind: 'json-glance',
  createDefault: () => ({ kind: 'json-glance', path: '', jsonPath: '', label: '', authHeader: '' }),
  fetchGlance: (service, integration, fetchImpl) => {
    if (!isJsonGlanceIntegration(integration)) {
      throw new Error('JSON glance integration requires path and jsonPath fields')
    }
    return fetchJsonGlance(service.url, integration, fetchImpl)
  },
}
