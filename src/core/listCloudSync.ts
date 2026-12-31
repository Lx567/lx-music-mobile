import { gzip } from 'pako'
import { getData, saveData } from '@/plugins/storage'
import { getListMusics } from '@/core/list'
import listState from '@/store/list/state'

const B64_CHARS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/'

const uint8ToBase64 = (bytes: Uint8Array): string => {
  let out = ''
  const len = bytes.length
  let i = 0
  for (; i + 2 < len; i += 3) {
    const n = (bytes[i] << 16) | (bytes[i + 1] << 8) | bytes[i + 2]
    out += B64_CHARS[(n >>> 18) & 63] +
      B64_CHARS[(n >>> 12) & 63] +
      B64_CHARS[(n >>> 6) & 63] +
      B64_CHARS[n & 63]
  }
  const rem = len - i
  if (rem === 1) {
    const n = bytes[i] << 16
    out += B64_CHARS[(n >>> 18) & 63] + B64_CHARS[(n >>> 12) & 63] + '=='
  } else if (rem === 2) {
    const n = (bytes[i] << 16) | (bytes[i + 1] << 8)
    out += B64_CHARS[(n >>> 18) & 63] + B64_CHARS[(n >>> 12) & 63] + B64_CHARS[(n >>> 6) & 63] + '='
  }
  return out
}

const STORAGE_KEY = '@list_cloud_sync_config_v1'
const TIMEOUT_MS = 180000

export interface ListCloudSyncConfig {
  repo: string
  path: string
  branch: string
  token: string
  lastUploadTime: number
}

export const DEFAULT_LIST_CLOUD_SYNC_CONFIG: ListCloudSyncConfig = {
  repo: 'lx567567/lx-music-sources',
  path: 'lx_list.lxmc',
  branch: 'master',
  token: '',
  lastUploadTime: 0,
}

export const getListCloudSyncConfig = async(): Promise<ListCloudSyncConfig> => {
  const saved = await getData<Partial<ListCloudSyncConfig>>(STORAGE_KEY)
  return {
    ...DEFAULT_LIST_CLOUD_SYNC_CONFIG,
    ...(saved ?? {}),
  }
}

export const saveListCloudSyncConfig = async(cfg: ListCloudSyncConfig) => {
  await saveData(STORAGE_KEY, cfg)
}

const getAllLists = async() => {
  const lists = []
  lists.push(await getListMusics(listState.defaultList.id).then(musics => ({ ...listState.defaultList, list: musics })))
  lists.push(await getListMusics(listState.loveList.id).then(musics => ({ ...listState.loveList, list: musics })))
  for (const list of listState.userList) {
    lists.push(await getListMusics(list.id).then(musics => ({ ...list, list: musics })))
  }
  return lists
}

const fetchWithTimeout = async(url: string, init: RequestInit) => {
  const ctrl = new global.AbortController()
  const timer = setTimeout(() => { ctrl.abort() }, TIMEOUT_MS)
  try {
    return await global.fetch(url, { ...init, signal: ctrl.signal })
  } finally {
    clearTimeout(timer)
  }
}

export interface UploadResult {
  listCount: number
  songCount: number
  byteSize: number
  rawUrl: string
}

export const uploadPlayListToGitee = async(override?: Partial<ListCloudSyncConfig>): Promise<UploadResult> => {
  const prev = await getListCloudSyncConfig()
  const cfg: ListCloudSyncConfig = {
    ...prev,
    ...(override ?? {}),
    repo: (override?.repo ?? prev.repo).trim(),
    path: (override?.path ?? prev.path).trim().replace(/^\/+/, ''),
    branch: (override?.branch ?? prev.branch).trim() || 'master',
    token: (override?.token ?? prev.token).trim(),
  }
  if (!cfg.token) throw new Error('请先配置 Gitee 私人令牌')
  if (!cfg.repo || !cfg.repo.includes('/')) throw new Error('仓库格式应为 用户名/仓库名')
  if (!cfg.path) throw new Error('请填写远程文件路径（如 lx_list.lxmc）')

  const lists = await getAllLists()
  const songCount = lists.reduce((sum, l) => sum + (l.list?.length ?? 0), 0)
  const payload = JSON.stringify({ type: 'playList_v2', data: lists })
  const gzBytes = gzip(payload)
  const base64Content = uint8ToBase64(gzBytes)

  const apiBase = `https://gitee.com/api/v5/repos/${cfg.repo}/contents/${cfg.path}`
  let existingSha = ''
  const getResp = await fetchWithTimeout(
    `${apiBase}?ref=${encodeURIComponent(cfg.branch)}&access_token=${encodeURIComponent(cfg.token)}`,
    { method: 'GET', headers: { 'Cache-Control': 'no-cache' } },
  )
  if (getResp.status === 200) {
    const info = await getResp.json() as { sha?: string }
    if (info?.sha) existingSha = info.sha
  } else if (getResp.status === 401 || getResp.status === 403) {
    throw new Error(`Gitee 鉴权失败（HTTP ${getResp.status}），请检查私人令牌`)
  } else if (getResp.status !== 404) {
    throw new Error(`查询远程文件失败（HTTP ${getResp.status}）`)
  }

  const now = new Date().toISOString().replace('T', ' ').slice(0, 19)
  const bodyObj: Record<string, string> = {
    access_token: cfg.token,
    content: base64Content,
    message: `sync: update ${cfg.path} (${now})`,
    branch: cfg.branch,
  }
  if (existingSha) bodyObj.sha = existingSha

  const putResp = await fetchWithTimeout(apiBase, {
    method: existingSha ? 'PUT' : 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(bodyObj),
  })
  if (!putResp.ok) {
    const errText = await putResp.text().catch(() => '')
    throw new Error(`上传失败（HTTP ${putResp.status}）${errText ? ': ' + errText.slice(0, 120) : ''}`)
  }

  await saveListCloudSyncConfig({
    ...cfg,
    lastUploadTime: Date.now(),
  })

  return {
    listCount: lists.length,
    songCount,
    byteSize: gzBytes.length,
    rawUrl: `https://gitee.com/${cfg.repo}/raw/${cfg.branch}/${cfg.path}`,
  }
}
