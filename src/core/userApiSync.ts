import { state as userApiState } from '@/store/userApi'
import settingState from '@/store/setting/state'
import {
  getUserApiList,
  getUserApiSyncConfig,
  saveUserApiSyncConfig,
  upsertSyncedUserApi,
} from '@/utils/data'
import { httpFetch } from '@/utils/request'
import { log } from '@/utils/log'
import apiSourceInfo from '@/utils/musicSdk/api-source-info'
import { removeUserApi, setUserApi, setUserApiList } from './userApi'
import { setApiSource } from './apiSource'

interface RemoteSourceEntry {
  url: string
  script?: string
  name?: string
}

const MAX_USER_API_COUNT = 20
const MAX_SCRIPT_SIZE = 9_000_000
const SYNC_TIMEOUT_MS = 180000

const resolveUrl = (baseUrl: string, target: string): string => {
  const trimmed = target.trim()
  if (/^https?:\/\//i.test(trimmed)) return trimmed
  if (/^\/\//.test(trimmed)) {
    const scheme = /^https:/i.test(baseUrl) ? 'https:' : 'http:'
    return `${scheme}${trimmed}`
  }
  const match = /^(https?:\/\/[^/?#]+)(\/[^?#]*)?/i.exec(baseUrl)
  if (!match) return ''
  const origin = match[1]
  const basePath = match[2] || '/'
  if (trimmed.startsWith('/')) return `${origin}${trimmed}`
  const dir = basePath.slice(0, basePath.lastIndexOf('/') + 1)
  const parts = `${dir}${trimmed}`.split('/')
  const stack: string[] = []
  for (const part of parts) {
    if (!part || part === '.') continue
    if (part === '..') stack.pop()
    else stack.push(part)
  }
  return `${origin}/${stack.join('/')}`
}

const parseManifest = (raw: unknown, manifestUrl: string): RemoteSourceEntry[] => {
  const entries: RemoteSourceEntry[] = []
  const pushItem = (item: unknown) => {
    if (typeof item === 'string') {
      const resolved = resolveUrl(manifestUrl, item)
      if (resolved) entries.push({ url: resolved })
      return
    }
    if (!item || typeof item !== 'object') return
    const obj = item as Record<string, unknown>
    if (obj.enabled === false) return
    const name = typeof obj.name === 'string' ? obj.name.trim() : undefined
    if (typeof obj.script === 'string' && obj.script.trim()) {
      const rawUrl = typeof obj.url === 'string' && obj.url.trim()
        ? resolveUrl(manifestUrl, obj.url)
        : `inline://${manifestUrl}#${encodeURIComponent(name || String(entries.length))}`
      entries.push({ url: rawUrl, script: obj.script, name })
      return
    }
    if (typeof obj.url === 'string' && obj.url.trim()) {
      const resolved = resolveUrl(manifestUrl, obj.url)
      if (resolved) entries.push({ url: resolved, name })
    }
  }

  if (Array.isArray(raw)) {
    raw.forEach(pushItem)
    return entries
  }
  if (raw && typeof raw === 'object') {
    const obj = raw as Record<string, unknown>
    const list = Array.isArray(obj.sources)
      ? obj.sources
      : Array.isArray(obj.urls)
        ? obj.urls
        : Array.isArray(obj.list)
          ? obj.list
          : null
    if (list) {
      list.forEach(pushItem)
      return entries
    }
  }
  if (typeof raw === 'string') {
    const trimmed = raw.trim()
    if (!trimmed) return []
    try {
      const parsed = JSON.parse(trimmed)
      return parseManifest(parsed, manifestUrl)
    } catch {}
    const lines = trimmed.split(/\r?\n/)
    for (const line of lines) {
      const s = line.trim()
      if (!s || s.startsWith('#') || s.startsWith('//')) continue
      const resolved = resolveUrl(manifestUrl, s)
      if (resolved) entries.push({ url: resolved })
    }
  }
  return entries
}

let isSyncing = false

export const getIsSyncingUserApis = () => isSyncing

export const syncUserApisFromUrl = async(
  url: string,
  options?: { removeMissing?: boolean, autoSync?: boolean },
): Promise<LX.UserApi.UserApiSyncResult> => {
  const cleanUrl = url.trim()
  if (!/^https?:\/\//i.test(cleanUrl)) {
    throw new Error(global.i18n.t('user_api_sync_invalid_url'))
  }
  if (isSyncing) {
    throw new Error(global.i18n.t('user_api_sync_running'))
  }

  isSyncing = true
  try {
    const prevConfig = await getUserApiSyncConfig()
    const removeMissing = options?.removeMissing ?? prevConfig.removeMissing
    const autoSync = options?.autoSync ?? prevConfig.autoSync

    await getUserApiList()

    const resp = await httpFetch(cleanUrl, {
      method: 'get',
      headers: { 'Cache-Control': 'no-cache' },
      cache: 'no-store',
      timeout: SYNC_TIMEOUT_MS,
    }).promise
    if (resp.statusCode && resp.statusCode >= 400) {
      throw new Error(`HTTP ${resp.statusCode}`)
    }

    const entries = parseManifest(resp.body, cleanUrl)
    if (!entries.length) {
      throw new Error(global.i18n.t('user_api_sync_empty_manifest'))
    }

    const result: LX.UserApi.UserApiSyncResult = {
      added: 0,
      updated: 0,
      unchanged: 0,
      removed: 0,
      failed: 0,
      errors: [],
    }

    const activeId = settingState.setting['common.apiSource']
    let activeUpdated = false
    const seenIds = new Set<string>()
    const seenRemoteUrls = new Set<string>()
    const expectedUrls = new Set(entries.map(e => e.url))
    const expectedNames = new Set(entries.map(e => e.name).filter((n): n is string => Boolean(n)))

    const downloaded: Array<{ entry: RemoteSourceEntry, script: string, parsedName: string }> = []

    await Promise.all(entries.map(async(entry) => {
      const label = entry.name || entry.url
      try {
        let script = entry.script
        if (script == null) {
          const scriptResp = await httpFetch(entry.url, {
            method: 'get',
            headers: { 'Cache-Control': 'no-cache' },
            cache: 'no-store',
            timeout: SYNC_TIMEOUT_MS,
          }).promise
          if (scriptResp.statusCode && scriptResp.statusCode >= 400) {
            throw new Error(`HTTP ${scriptResp.statusCode}`)
          }
          if (typeof scriptResp.body !== 'string') {
            throw new Error('Response is not a JS script')
          }
          script = scriptResp.body
        }
        if (script.length > MAX_SCRIPT_SIZE) {
          throw new Error('Too large script')
        }
        const header = /^\/\*[\S|\s]+?\*\//.exec(script)
        if (!header) {
          throw new Error(global.i18n.t('user_api_add_failed_tip'))
        }
        const nameMatch = header[0].match(/^\s?\*\s?@name\s(.+)$/m)
        const parsedName = nameMatch ? nameMatch[1].trim() : (entry.name || '')
        if (parsedName) expectedNames.add(parsedName)
        downloaded.push({ entry, script, parsedName })
      } catch (err: any) {
        result.failed++
        const msg = err?.message ?? String(err)
        result.errors.push(`${label}: ${msg}`)
        log.error(`[userApiSync] failed for ${label}: ${msg}`)
      }
    }))

    // If all downloads failed, leave local sources untouched
    if (!downloaded.length) {
      throw new Error(result.errors.join('\n') || global.i18n.t('user_api_sync_empty_manifest'))
    }

    // Strict mirror mode: remove local sources no longer in remote manifest FIRST
    // (frees slots under MAX_USER_API_COUNT so new remote sources can always be added)
    if (removeMissing) {
      const latestList = await getUserApiList()
      const removeIds = latestList
        .filter(api => {
          const matchesExpectedUrl = Boolean(api.remoteUrl && expectedUrls.has(api.remoteUrl))
          const matchesExpectedName = expectedNames.has(api.name)
          return !matchesExpectedUrl && !matchesExpectedName
        })
        .map(api => api.id)
      if (removeIds.length) {
        await removeUserApi([...removeIds])
        result.removed = removeIds.length
      }
    }

    for (const { entry, script, parsedName } of downloaded) {
      const label = entry.name || entry.url
      try {
        const existingList = await getUserApiList()
        if (existingList.length >= MAX_USER_API_COUNT &&
          !existingList.some(api => api.remoteUrl === entry.url || (parsedName && api.name === parsedName))) {
          throw new Error(global.i18n.t('user_api_max_tip'))
        }

        const { status, info } = await upsertSyncedUserApi(script, {
          remoteUrl: entry.url,
          syncedFrom: cleanUrl,
          fallbackName: entry.name,
        })
        seenIds.add(info.id)
        seenRemoteUrls.add(entry.url)
        if (status === 'added') result.added++
        else if (status === 'updated') {
          result.updated++
          if (info.id === activeId) activeUpdated = true
        } else {
          result.unchanged++
        }
      } catch (err: any) {
        result.failed++
        const msg = err?.message ?? String(err)
        result.errors.push(`${label}: ${msg}`)
        log.error(`[userApiSync] upsert failed for ${label}: ${msg}`)
      }
    }

    const finalList = await getUserApiList()
    setUserApiList(finalList)

    // Ensure active source stays valid; prefer first synced remote source if previous was removed
    const activeStillExists = finalList.some(api => api.id === activeId)
    if (activeUpdated && activeStillExists && activeId && /^user_api/.test(activeId)) {
      void setUserApi(activeId).catch(err => {
        log.error(`[userApiSync] reload active api failed: ${err?.message ?? err}`)
      })
    } else if (/^user_api/.test(activeId) && !activeStillExists) {
      const preferred = finalList.find(api => seenIds.has(api.id))?.id ??
        finalList[0]?.id ??
        apiSourceInfo.find(api => !api.disabled)?.id ??
        userApiState.list[0]?.id ??
        ''
      if (preferred) setApiSource(preferred)
    }

    await saveUserApiSyncConfig({
      url: cleanUrl,
      autoSync,
      removeMissing,
      lastSyncTime: Date.now(),
    })

    return result
  } finally {
    isSyncing = false
  }
}
