'use client'

import { useState, type FormEvent } from 'react'
import { catalogUrlUsesHostTemplate, substituteHostInUrl } from '@/lib/catalog/host-template'
import type { DisplayService } from '@/lib/config/types'
import { parseTagsInput } from '@/lib/config/mutations'
import {
  isApiKeyIntegration,
  isHttpHealthIntegration,
  isJsonGlanceIntegration,
  isQnapIntegration,
  type ServiceIntegration,
} from '@/lib/integrations/types'

type CustomGlanceMode = 'none' | 'http-health' | 'json-glance'

function canUseCustomGlance(integration: DisplayService['integration']): boolean {
  return (
    integration == null ||
    isHttpHealthIntegration(integration) ||
    isJsonGlanceIntegration(integration)
  )
}

function initialCustomGlanceMode(integration: DisplayService['integration']): CustomGlanceMode {
  if (!integration) return 'none'
  if (isHttpHealthIntegration(integration)) return 'http-health'
  if (isJsonGlanceIntegration(integration)) return 'json-glance'
  return 'none'
}

export function ServiceForm({
  service,
  hostPresets = [],
  onSave,
  onRemove,
  removeLabel = 'Remove',
}: {
  service: DisplayService
  hostPresets?: string[]
  onSave: (
    patch: Pick<DisplayService, 'name' | 'url' | 'openUrl' | 'logo' | 'tags' | 'integration'>,
  ) => void | Promise<void>
  onRemove: () => void | Promise<void>
  removeLabel?: string
}) {
  const [name, setName] = useState(service.name)
  const [url, setUrl] = useState(service.url)
  const [openUrl, setOpenUrl] = useState(service.openUrl ?? '')
  const [logo, setLogo] = useState(service.logo)
  const [tags, setTags] = useState(service.tags.join(', '))
  const [apiKey, setApiKey] = useState(
    service.integration && isApiKeyIntegration(service.integration)
      ? service.integration.apiKey
      : '',
  )
  const [showSecret, setShowSecret] = useState(false)
  const [username, setUsername] = useState(
    service.integration && isQnapIntegration(service.integration) ? service.integration.username : '',
  )
  const [password, setPassword] = useState(
    service.integration && isQnapIntegration(service.integration) ? service.integration.password : '',
  )
  const [customGlanceMode, setCustomGlanceMode] = useState<CustomGlanceMode>(() =>
    initialCustomGlanceMode(service.integration),
  )
  const [healthPath, setHealthPath] = useState(
    service.integration && isHttpHealthIntegration(service.integration)
      ? service.integration.path
      : '',
  )
  const [jsonEndpointPath, setJsonEndpointPath] = useState(
    service.integration && isJsonGlanceIntegration(service.integration)
      ? service.integration.path
      : '',
  )
  const [jsonFieldPath, setJsonFieldPath] = useState(
    service.integration && isJsonGlanceIntegration(service.integration)
      ? service.integration.jsonPath
      : '',
  )
  const [jsonLabel, setJsonLabel] = useState(
    service.integration && isJsonGlanceIntegration(service.integration)
      ? (service.integration.label ?? '')
      : '',
  )
  const [jsonAuthHeader, setJsonAuthHeader] = useState(
    service.integration && isJsonGlanceIntegration(service.integration)
      ? (service.integration.authHeader ?? '')
      : '',
  )
  const [testing, setTesting] = useState(false)
  const [testResult, setTestResult] = useState<{ ok: boolean; message: string } | null>(null)

  function buildIntegration(): ServiceIntegration | null {
    if (canUseCustomGlance(service.integration)) {
      if (customGlanceMode === 'http-health') {
        return { kind: 'http-health', path: healthPath.trim() }
      }
      if (customGlanceMode === 'json-glance') {
        return {
          kind: 'json-glance',
          path: jsonEndpointPath.trim(),
          jsonPath: jsonFieldPath.trim(),
          ...(jsonLabel.trim() ? { label: jsonLabel.trim() } : {}),
          ...(jsonAuthHeader.trim() ? { authHeader: jsonAuthHeader.trim() } : {}),
        }
      }
      return null
    }
    if (!service.integration) return null
    if (isQnapIntegration(service.integration)) {
      return { kind: 'qnap', username, password }
    }
    return { ...service.integration, apiKey }
  }

  async function onSubmit(event: FormEvent) {
    event.preventDefault()
    await onSave({
      name,
      url,
      openUrl: openUrl.trim() || null,
      logo,
      tags: parseTagsInput(tags),
      integration: buildIntegration(),
    })
  }

  async function onTestConnection() {
    const integration = buildIntegration()
    if (!integration) return

    setTesting(true)
    setTestResult(null)

    try {
      const response = await fetch('/api/integrations/test', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url, integration }),
      })
      const body = (await response.json()) as { ok: boolean; text?: string; error?: string }

      if (body.ok) {
        setTestResult({ ok: true, message: body.text ?? 'Connected' })
      } else {
        setTestResult({ ok: false, message: body.error ?? 'Connection failed' })
      }
    } catch {
      setTestResult({ ok: false, message: 'Connection failed' })
    } finally {
      setTesting(false)
    }
  }

  const showCustomGlance = canUseCustomGlance(service.integration)
  const usesSlzbWebLogin = service.integration?.kind === 'slzb-os'
  const hasTestableIntegration =
    (showCustomGlance && customGlanceMode !== 'none') ||
    (service.integration != null && !showCustomGlance)

  const inputClass = 'mt-1 w-full rounded-lg bg-white/10 px-3 py-2 text-base sm:text-sm'

  return (
    <form className="flex flex-col gap-3" onSubmit={onSubmit}>
      <label className="text-sm">
        Name
        <input
          className={inputClass}
          value={name}
          onChange={(event) => setName(event.target.value)}
          required
        />
      </label>
      <label className="text-sm">
        URL
        <input
          className={inputClass}
          value={url}
          onChange={(event) => setUrl(event.target.value)}
          required
        />
      </label>
      <p className="text-xs text-white/50">
        Used for glances and health checks from the wilab server. Prefer a hostname the server can
        reach (not browser-only DNS).
      </p>
      {catalogUrlUsesHostTemplate(url) && hostPresets.length > 0 && (
        <div className="flex flex-wrap items-center gap-2 text-xs text-slate-300">
          <span>Use preset:</span>
          {hostPresets.map((host) => (
            <button
              key={host}
              type="button"
              className="rounded-full bg-white/10 px-2.5 py-1 hover:bg-white/20"
              onClick={() => setUrl(substituteHostInUrl(url, host))}
            >
              {host}
            </button>
          ))}
        </div>
      )}
      <label className="text-sm">
        Open URL (optional)
        <input
          className={inputClass}
          value={openUrl}
          onChange={(event) => setOpenUrl(event.target.value)}
          placeholder="Leave blank to open the service URL"
        />
      </label>
      <p className="text-xs text-white/50">
        Browser link for the tile when you open wilab remotely (Tailscale, reverse proxy, VPN).
        Glances still use the service URL above.
      </p>
      <label className="text-sm">
        Logo URL
        <input
          className={inputClass}
          value={logo}
          onChange={(event) => setLogo(event.target.value)}
          placeholder="Leave blank to use catalog logo"
        />
      </label>
      <label className="text-sm">
        Tags (comma-separated)
        <input
          className={inputClass}
          value={tags}
          onChange={(event) => setTags(event.target.value)}
        />
      </label>
      {showCustomGlance && (
        <div className="flex flex-col gap-2.5 rounded-xl bg-white/5 p-3">
          <div className="flex flex-wrap gap-3 text-sm">
            <label className="flex items-center gap-1.5">
              <input
                type="checkbox"
                checked={customGlanceMode === 'http-health'}
                onChange={(event) => {
                  setCustomGlanceMode(event.target.checked ? 'http-health' : 'none')
                  setTestResult(null)
                }}
              />
              HTTP health check
            </label>
            <label className="flex items-center gap-1.5">
              <input
                type="checkbox"
                checked={customGlanceMode === 'json-glance'}
                onChange={(event) => {
                  setCustomGlanceMode(event.target.checked ? 'json-glance' : 'none')
                  setTestResult(null)
                }}
              />
              JSON endpoint glance
            </label>
          </div>
          {customGlanceMode === 'http-health' && (
            <>
              <label className="text-sm">
                Health path (optional)
                <input
                  className={inputClass}
                  value={healthPath}
                  onChange={(event) => setHealthPath(event.target.value)}
                  placeholder="Leave blank to use the service URL"
                />
              </label>
              <p className="text-xs text-white/50">
                Polls the service URL (or this path on the same host) and shows Up or the HTTP
                status on the tile.
              </p>
            </>
          )}
          {customGlanceMode === 'json-glance' && (
            <>
              <label className="text-sm">
                JSON endpoint path
                <input
                  className={inputClass}
                  value={jsonEndpointPath}
                  onChange={(event) => setJsonEndpointPath(event.target.value)}
                  placeholder="/api/status"
                />
              </label>
              <label className="text-sm">
                JSON field path
                <input
                  className={inputClass}
                  value={jsonFieldPath}
                  onChange={(event) => setJsonFieldPath(event.target.value)}
                  placeholder="data.activeUsers"
                  required
                />
              </label>
              <label className="text-sm">
                Label template (optional)
                <input
                  className={inputClass}
                  value={jsonLabel}
                  onChange={(event) => setJsonLabel(event.target.value)}
                  placeholder="{value} online (or suffix like online)"
                />
              </label>
              <label className="text-sm">
                Auth header (optional)
                <input
                  type={showSecret ? 'text' : 'password'}
                  className={inputClass}
                  value={jsonAuthHeader}
                  onChange={(event) => setJsonAuthHeader(event.target.value)}
                  placeholder="Bearer token or X-Api-Key: secret"
                />
              </label>
            </>
          )}
        </div>
      )}
      {service.integration && isQnapIntegration(service.integration) && (
        <>
          <label className="text-sm">
            QNAP username
            <input
              className={inputClass}
              value={username}
              onChange={(event) => setUsername(event.target.value)}
              autoComplete="username"
            />
          </label>
          <label className="text-sm">
            QNAP password
            <input
              type="password"
              className={inputClass}
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              autoComplete="current-password"
            />
          </label>
          <p className="text-xs text-white/50">
            Use a local QTS account without 2-step verification. Password is stored in your wilab
            config.
          </p>
        </>
      )}
      {service.integration && isApiKeyIntegration(service.integration) && (
        <label className="text-sm">
          <div className="flex items-center justify-between gap-2">
            <span>{usesSlzbWebLogin ? 'SLZB-OS web login' : `${service.integration.kind} API key`}</span>
            <button
              type="button"
              className="text-xs text-sky-300 hover:text-sky-200"
              onClick={() => setShowSecret((current) => !current)}
            >
              {showSecret ? 'Hide' : 'Show'}
            </button>
          </div>
          <input
            type={showSecret ? 'text' : 'password'}
            className={inputClass}
            value={apiKey}
            onChange={(event) => setApiKey(event.target.value)}
            placeholder={usesSlzbWebLogin ? 'username:password' : 'API key'}
            autoComplete="off"
          />
          {usesSlzbWebLogin && (
            <span className="mt-1 block text-xs text-white/50">
              Use the device’s web login. Leave blank if web server authentication is disabled.
            </span>
          )}
        </label>
      )}
      {hasTestableIntegration && (
        <div className="flex flex-col gap-2">
          <button
            type="button"
            className="self-start rounded-lg border border-white/20 px-3 py-1.5 text-sm disabled:opacity-50"
            disabled={testing || !url}
            onClick={() => void onTestConnection()}
          >
            {testing ? 'Testing…' : 'Test connection'}
          </button>
          {testResult && (
            <p
              className={`text-sm ${testResult.ok ? 'text-emerald-300' : 'text-rose-300'}`}
              role="status"
            >
              {testResult.ok ? `Connected: ${testResult.message}` : testResult.message}
            </p>
          )}
        </div>
      )}
      <div className="mt-2 flex justify-between">
        <button type="button" className="text-sm text-rose-300" onClick={() => void onRemove()}>
          {removeLabel}
        </button>
        <button type="submit" className="rounded-lg bg-sky-400 px-4 py-2 text-sm text-black">
          Save
        </button>
      </div>
    </form>
  )
}
