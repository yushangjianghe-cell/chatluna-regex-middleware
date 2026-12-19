import { send } from '@koishijs/client'

export interface WorldInfo {
  id: string
  keys: string[]
  content: string
  enabled: boolean
  caseSensitive: boolean
  constant: boolean
  order: number
  insertPosition: string
  scanDepth?: number
  recursiveScan?: boolean
  maxRecursionDepth?: number
  comment?: string
  probability?: number
  useProbability?: boolean
  matchWholeWord?: boolean
  createdAt: number
  updatedAt: number
}

export interface Preset {
  id: string
  name: string
  description: string
  content: string
  authorsNote: string
  worldInfo: string[]
  boundRegex?: string[]
  enabled: boolean
  createdAt: number
  updatedAt: number
}

export type LogLevel = 'quiet' | 'normal' | 'verbose'

export interface RuntimeSnapshot {
  version: string
  chatCount: number
  injectionCount: number
  lastChatAgo?: string
  lastInjectionAgo?: string
  lastSkipReason?: string
  lastError?: string
  lastCandidateEntries?: number
  lastMatchedBooks?: number
  [key: string]: unknown
}

export interface PluginStatus {
  pluginEnabled: boolean
  chatlunaReady: boolean
  stats: {
    totalWorldInfo: number
    enabledWorldInfo: number
    totalPresets: number
  }
  activePreset: { id: string; name: string } | null
  dataFile: string
  version?: string
  logLevel?: LogLevel
  runtime?: RuntimeSnapshot
}

export interface PluginConfig {
  enabled: boolean
  dataFile: string
  injectLoreBooks: boolean
  injectAuthorsNote: boolean
  characterBridge: boolean
  scanDepth: number
  recursiveScan: boolean
  maxRecursionDepth: number
  matchWholeWord: boolean
  sanitizeForOneBot: boolean
  logLevel: LogLevel
  debug: boolean
}

async function downloadFile(url: string, filename: string): Promise<void> {
  const response = await fetch(url)
  if (!response.ok) throw new Error(`导出失败: ${response.status}`)
  const blob = await response.blob()
  const objectUrl = window.URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  anchor.href = objectUrl
  anchor.download = filename
  document.body.appendChild(anchor)
  anchor.click()
  document.body.removeChild(anchor)
  window.URL.revokeObjectURL(objectUrl)
}

export const api = {
  getWorldInfo: () => send<WorldInfo[]>('lorebook/get-world-info'),

  createWorldInfo: (data: Partial<WorldInfo>) =>
    send<WorldInfo>('lorebook/create-world-info', data),

  updateWorldInfo: (id: string, data: Partial<WorldInfo>) =>
    send<WorldInfo>('lorebook/update-world-info', { id, ...data }),

  deleteWorldInfo: (id: string) =>
    send<{ success: boolean }>('lorebook/delete-world-info', { id }),

  reorderWorldInfo: (orders: { id: string; order: number }[]) =>
    send<{ success: boolean }>('lorebook/reorder-world-info', orders),

  getPresets: () => send<Preset[]>('lorebook/get-presets'),

  createPreset: (data: Partial<Preset>) =>
    send<Preset>('lorebook/create-preset', data),

  updatePreset: (id: string, data: Partial<Preset>) =>
    send<Preset>('lorebook/update-preset', { id, ...data }),

  deletePreset: (id: string) =>
    send<{ success: boolean }>('lorebook/delete-preset', { id }),

  applyPreset: (id: string) =>
    send<{ success: boolean; name: string }>('lorebook/apply-preset', { id }),

  clearActivePreset: () => send<{ success: boolean }>('lorebook/clear-preset'),

  clearPresets: () => send<{ success: boolean; count: number }>('lorebook/clear-presets'),

  dedupePresets: () => send<{ success: boolean; removed: number; kept: number }>('lorebook/dedupe-presets'),

  getStatus: () => send<PluginStatus>('lorebook/get-status'),

  getConfig: () => send<PluginConfig>('lorebook/get-config'),

  setConfig: (data: PluginConfig) =>
    send<{ success: boolean }>('lorebook/set-config', data),

  async importFile(file: File): Promise<{ success: boolean; message: string }> {
    const content = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader()
      reader.onload = (event) => resolve(String(event.target?.result ?? ''))
      reader.onerror = () => reject(new Error('读取文件失败'))
      reader.readAsText(file)
    })
    return send('lorebook/import', { content, filename: file.name })
  },

  downloadWorldInfo: () => downloadFile('/lorebook/download-world-info', 'world-info.json'),

  downloadPresets: () => downloadFile('/lorebook/download-presets', 'presets.json'),

  downloadAll: () => downloadFile('/lorebook/download-all', 'chatluna-lorebook.json'),
}

export default api
