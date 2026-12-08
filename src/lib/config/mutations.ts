import type { CatalogEntry } from '@/lib/catalog/types'
import { createDefaultIntegration } from '@/lib/integrations/types'
import type { SearchProvider, Service, WilabConfig } from './types'

export function moveId(order: string[], id: string, beforeId: string | null): string[] {
  if (id === beforeId) return order
  const next = order.filter((entry) => entry !== id)
  if (beforeId == null) return [...next, id]
  const index = next.indexOf(beforeId)
  if (index < 0) return [...next, id]
  next.splice(index, 0, id)
  return next
}

export function stepId(order: string[], id: string, delta: -1 | 1): string[] {
  const index = order.indexOf(id)
  if (index < 0) return order
  const target = index + delta
  if (target < 0 || target >= order.length) return order
  const next = [...order]
  const [item] = next.splice(index, 1)
  next.splice(target, 0, item)
  return next
}

export function createServiceFromCatalog(entry: CatalogEntry, id: string): Service {
  return {
    id,
    catalogId: entry.id,
    name: entry.name,
    url: entry.defaultUrl,
    openUrl: null,
    logo: entry.logo,
    tags: [],
    integration: entry.integration ? createDefaultIntegration(entry.integration) : null,
  }
}

export function createCustomService(input: {
  id: string
  name: string
  url: string
  openUrl?: string | null
  logo: string
  tags: string[]
}): Service {
  const openUrl = input.openUrl?.trim() || null
  return {
    id: input.id,
    catalogId: null,
    name: input.name,
    url: input.url,
    openUrl,
    logo: input.logo,
    tags: input.tags,
    integration: null,
  }
}

export function addService(config: WilabConfig, service: Service): WilabConfig {
  return {
    ...config,
    services: [...config.services, service],
    gridOrder: [...config.gridOrder, service.id],
  }
}

export function addServiceFromCatalog(
  config: WilabConfig,
  entry: CatalogEntry,
  id: string,
): { config: WilabConfig; serviceId: string } {
  const service = createServiceFromCatalog(entry, id)
  return {
    config: addService(config, service),
    serviceId: service.id,
  }
}

export function updateService(
  config: WilabConfig,
  id: string,
  patch: Partial<Pick<Service, 'name' | 'url' | 'openUrl' | 'logo' | 'tags' | 'integration'>>,
): WilabConfig {
  return {
    ...config,
    services: config.services.map((service) => {
      if (service.id !== id) return service
      const next: Service = { ...service, ...patch }
      if ('openUrl' in patch) {
        next.openUrl = patch.openUrl?.trim() || null
      }
      return next
    }),
  }
}

export function removeService(config: WilabConfig, id: string): WilabConfig {
  return {
    ...config,
    services: config.services.filter((service) => service.id !== id),
    gridOrder: config.gridOrder.filter((entry) => entry !== id),
    pinnedOrder: config.pinnedOrder.filter((entry) => entry !== id),
  }
}

export function togglePin(config: WilabConfig, id: string): WilabConfig {
  const pinned = config.pinnedOrder.includes(id)
  return {
    ...config,
    pinnedOrder: pinned
      ? config.pinnedOrder.filter((entry) => entry !== id)
      : [...config.pinnedOrder, id],
  }
}

export function reorderGrid(
  config: WilabConfig,
  id: string,
  beforeId: string | null,
): WilabConfig {
  return {
    ...config,
    gridOrder: moveId(config.gridOrder, id, beforeId),
  }
}

export function reorderPinned(
  config: WilabConfig,
  id: string,
  beforeId: string | null,
): WilabConfig {
  return {
    ...config,
    pinnedOrder: moveId(config.pinnedOrder, id, beforeId),
  }
}

export function stepGrid(config: WilabConfig, id: string, delta: -1 | 1): WilabConfig {
  return {
    ...config,
    gridOrder: stepId(config.gridOrder, id, delta),
  }
}

export function stepPinned(config: WilabConfig, id: string, delta: -1 | 1): WilabConfig {
  return {
    ...config,
    pinnedOrder: stepId(config.pinnedOrder, id, delta),
  }
}

export function updateSearchProvider(
  config: WilabConfig,
  id: string,
  patch: Partial<Pick<SearchProvider, 'name' | 'template'>>,
): WilabConfig {
  return {
    ...config,
    searchProviders: config.searchProviders.map((provider) =>
      provider.id === id ? { ...provider, ...patch } : provider,
    ),
  }
}

export function addSearchProvider(config: WilabConfig, provider: SearchProvider): WilabConfig {
  return {
    ...config,
    searchProviders: [...config.searchProviders, provider],
    activeSearchProviderId: provider.id,
  }
}

export function setActiveSearchProvider(config: WilabConfig, id: string): WilabConfig {
  return {
    ...config,
    activeSearchProviderId: id,
  }
}

export function removeSearchProvider(config: WilabConfig, id: string): WilabConfig {
  if (config.searchProviders.length <= 1) return config
  const remaining = config.searchProviders.filter((provider) => provider.id !== id)
  if (remaining.length === config.searchProviders.length) return config
  const activeSearchProviderId =
    config.activeSearchProviderId === id
      ? (remaining[0]?.id ?? config.activeSearchProviderId)
      : config.activeSearchProviderId
  return {
    ...config,
    searchProviders: remaining,
    activeSearchProviderId,
  }
}

export function parseTagsInput(value: string): string[] {
  return value
    .split(',')
    .map((tag) => tag.trim())
    .filter(Boolean)
}

export function addHostPreset(config: WilabConfig, host: string): WilabConfig {
  const trimmed = host.trim()
  if (!trimmed || config.hostPresets.includes(trimmed)) return config
  return { ...config, hostPresets: [...config.hostPresets, trimmed] }
}

export function updateHostPreset(config: WilabConfig, index: number, host: string): WilabConfig {
  const trimmed = host.trim()
  if (index < 0 || index >= config.hostPresets.length) return config
  if (!trimmed) return removeHostPreset(config, index)
  const next = config.hostPresets.map((entry, i) => (i === index ? trimmed : entry))
  const seen = new Set<string>()
  const deduped: string[] = []
  for (const entry of next) {
    if (seen.has(entry)) continue
    seen.add(entry)
    deduped.push(entry)
  }
  return { ...config, hostPresets: deduped }
}

export function removeHostPreset(config: WilabConfig, index: number): WilabConfig {
  if (index < 0 || index >= config.hostPresets.length) return config
  return {
    ...config,
    hostPresets: config.hostPresets.filter((_, i) => i !== index),
  }
}
