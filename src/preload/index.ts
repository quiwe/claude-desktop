import { contextBridge, ipcRenderer } from 'electron'

export interface LogEntry {
  id: string
  level: 'info' | 'warning' | 'error'
  text: string
  timestamp: number
}

export interface LocalProviderConfig {
  id: 'ollama' | 'lmstudio' | 'openai-compatible'
  baseUrl: string
  apiKey: string
  model: string
  enabled: boolean
}

export interface AttachedFileMeta {
  id: string
  name: string
  type: 'text' | 'image'
  size: number
  path?: string
  mimeType?: string
}

export interface AttachedFileFull extends AttachedFileMeta {
  content?: string
  dataUrl?: string
}

export interface ElectronAPI {
  sendMessage: (prompt: string, attachments?: Array<{ id: string; name: string; type: 'text' | 'image'; content?: string; dataUrl?: string }>) => Promise<void>
  cancelMessage: () => Promise<void>
  onAssistantDelta: (cb: (content: string) => void) => () => void
  onAssistantDone: (cb: (data: { exitCode: number }) => void) => () => void
  onError: (cb: (data: { message: string }) => void) => () => void
  onStatus: (cb: (data: { text: string; level: string }) => void) => () => void
  onLog: (cb: (entry: LogEntry) => void) => () => void
  onSettingsChanged: (cb: (settings: Record<string, unknown>) => void) => () => void
  getSettings: () => Promise<Record<string, unknown>>
  setSettings: (settings: Record<string, unknown>) => Promise<Record<string, unknown>>
  getConversations: () => Promise<Record<string, unknown>[]>
  saveConversations: (conversations: Record<string, unknown>[]) => Promise<void>
  checkCliPath: (path: string) => Promise<{ found: boolean; version?: string }>
  listModels: (envConfig: string) => Promise<{ models?: string[]; error?: string }>
  testLocalConnection: (config: LocalProviderConfig) => Promise<{ ok: boolean; error?: string }>
  listLocalModels: (config: LocalProviderConfig) => Promise<{ ok: boolean; models?: string[]; error?: string }>
  pickFiles: (options?: { types?: string[] }) => Promise<AttachedFileMeta[]>
  readFileContent: (file: AttachedFileMeta) => Promise<AttachedFileFull>
  // Skills
  getAllSkills: () => Promise<Array<{ name: string; description: string; priority: number; tags: string[]; hidden: boolean; multiEnable: boolean }>>
  reloadSkills: () => Promise<string[]>
  explainSkills: (prompt: string) => Promise<string>
  onActiveSkills: (cb: (names: string[]) => void) => () => void
  getSkillSettings: () => Promise<Record<string, boolean>>
  setSkillSettings: (settings: Record<string, boolean>) => Promise<Record<string, boolean>>
  saveSkill: (skill: { name: string; description: string; instruction: string; tags: string[]; triggers: Array<{ keyword?: string; regex?: string; field?: string }>; priority: number; hidden: boolean }) => Promise<{ ok: boolean; error?: string }>
}

const api: ElectronAPI = {
  sendMessage: (prompt, attachments) => ipcRenderer.invoke('claude:send', { prompt, attachments }),
  cancelMessage: () => ipcRenderer.invoke('claude:cancel'),
  onAssistantDelta: (cb) => {
    const h = (_: Electron.IpcRendererEvent, d: { content: string }) => cb(d.content)
    ipcRenderer.on('assistant_delta', h)
    return () => ipcRenderer.removeListener('assistant_delta', h)
  },
  onAssistantDone: (cb) => {
    const h = (_: Electron.IpcRendererEvent, d: { exitCode: number }) => cb(d)
    ipcRenderer.on('assistant_done', h)
    return () => ipcRenderer.removeListener('assistant_done', h)
  },
  onError: (cb) => {
    const h = (_: Electron.IpcRendererEvent, d: { message: string }) => cb(d)
    ipcRenderer.on('error', h)
    return () => ipcRenderer.removeListener('error', h)
  },
  onStatus: (cb) => {
    const h = (_: Electron.IpcRendererEvent, d: { text: string; level: string }) => cb(d)
    ipcRenderer.on('status', h)
    return () => ipcRenderer.removeListener('status', h)
  },
  onLog: (cb) => {
    const h = (_: Electron.IpcRendererEvent, entry: LogEntry) => cb(entry)
    ipcRenderer.on('log', h)
    return () => ipcRenderer.removeListener('log', h)
  },
  onSettingsChanged: (cb) => {
    const h = (_: Electron.IpcRendererEvent, s: Record<string, unknown>) => cb(s)
    ipcRenderer.on('settings:changed', h)
    return () => ipcRenderer.removeListener('settings:changed', h)
  },
  getSettings: () => ipcRenderer.invoke('settings:get-all'),
  setSettings: (s) => ipcRenderer.invoke('settings:set', s),
  resetSettings: () => ipcRenderer.invoke('settings:reset'),
  getConversations: () => ipcRenderer.invoke('conversations:get'),
  saveConversations: (c) => ipcRenderer.invoke('conversations:save', c),
  conversationExport: (sessionId: string) => ipcRenderer.invoke('conversation:export', sessionId),
  checkCliPath: (path) => ipcRenderer.invoke('claude:check-path', path),
  listModels: (envConfig) => ipcRenderer.invoke('models:list', envConfig),
  testLocalConnection: (config) => ipcRenderer.invoke('local:test', config),
  listLocalModels: (config) => ipcRenderer.invoke('local:list-models', config),
  pickFiles: (options) => ipcRenderer.invoke('file:pick', options ?? {}),
  readFileContent: (file) => ipcRenderer.invoke('file:read', file),
  // Skills
  getAllSkills: () => ipcRenderer.invoke('skills:get-all'),
  reloadSkills: () => ipcRenderer.invoke('skills:reload'),
  explainSkills: (prompt) => ipcRenderer.invoke('skills:explain', prompt),
  onActiveSkills: (cb) => {
    const h = (_: Electron.IpcRendererEvent, names: string[]) => cb(names)
    ipcRenderer.on('skills:active', h)
    return () => ipcRenderer.removeListener('skills:active', h)
  },
  getSkillSettings: () => ipcRenderer.invoke('skills:get-settings'),
  setSkillSettings: (settings) => ipcRenderer.invoke('skills:set-settings', settings),
  saveSkill: (skill) => ipcRenderer.invoke('skills:save', skill),
  importSkillFromGithub: (url: string) => ipcRenderer.invoke('skills:import-from-github', url),
  // Session
  sessionList: () => ipcRenderer.invoke('session:list'),
  sessionGet: (id: string) => ipcRenderer.invoke('session:get', id),
  sessionGetActive: () => ipcRenderer.invoke('session:get-active'),
  sessionSetActive: (id: string) => ipcRenderer.invoke('session:set-active', id),
  sessionCreate: (override?: Record<string, unknown>) => ipcRenderer.invoke('session:create', override ?? {}),
  sessionDelete: (id: string) => ipcRenderer.invoke('session:delete', id),
  sessionClear: () => ipcRenderer.invoke('session:clear'),
  sessionSearch: (query: string) => ipcRenderer.invoke('session:search', query),
  // Message
  messageAppend: (sessionId: string, message: Record<string, unknown>) => ipcRenderer.invoke('message:append', sessionId, message),
  messagePatchLast: (sessionId: string, patch: Record<string, unknown>) => ipcRenderer.invoke('message:patch-last', sessionId, patch),
  messagePopLast: (sessionId: string) => ipcRenderer.invoke('message:pop-last', sessionId),
  // Draft
  draftSave: (sessionId: string, content: string) => ipcRenderer.invoke('draft:save', sessionId, content),
  draftLoad: (sessionId: string) => ipcRenderer.invoke('draft:load', sessionId),
  draftClear: (sessionId: string) => ipcRenderer.invoke('draft:clear', sessionId),
  // Snapshot
  snapshotSave: (sessionId: string, messages: Record<string, unknown>[]) => ipcRenderer.invoke('snapshot:save', sessionId, messages),
  snapshotGet: () => ipcRenderer.invoke('snapshot:get'),
  snapshotRestore: () => ipcRenderer.invoke('snapshot:restore'),
  snapshotClear: () => ipcRenderer.invoke('snapshot:clear'),
  // Prompt Library
  promptList: () => ipcRenderer.invoke('prompt:list'),
  promptByCategory: (category: string) => ipcRenderer.invoke('prompt:by-category', category),
  promptGet: (id: string) => ipcRenderer.invoke('prompt:get', id),
  promptCreate: (patch: Record<string, unknown>) => ipcRenderer.invoke('prompt:create', patch),
  promptUpdate: (id: string, patch: Record<string, unknown>) => ipcRenderer.invoke('prompt:update', id, patch),
  promptDelete: (id: string) => ipcRenderer.invoke('prompt:delete', id),
  promptRecent: (limit?: number) => ipcRenderer.invoke('prompt:recent', limit),
  promptUse: (id: string, variables?: Record<string, string>) => ipcRenderer.invoke('prompt:use', id, variables),
  promptExtractVars: (content: string) => ipcRenderer.invoke('prompt:extract-vars', content),
  promptCategories: () => ipcRenderer.invoke('prompt:categories'),
  // Chat
  chatSend: (payload: { prompt: string; sessionId: string; attachments?: Record<string, unknown>[] }) => ipcRenderer.invoke('chat:send', payload),
  chatCancel: () => ipcRenderer.invoke('chat:cancel'),
  chatCheckCli: (path: string) => ipcRenderer.invoke('chat:check-cli', path),
  // Provider
  providerTest: (config: Record<string, unknown>) => ipcRenderer.invoke('provider:test', config),
  providerListModels: (config: Record<string, unknown>) => ipcRenderer.invoke('provider:list-models', config),
  // App
  appInfo: () => ipcRenderer.invoke('app:info'),
  shellOpenExternal: (url: string) => ipcRenderer.invoke('shell:open-external', url),
  windowMinimize: () => ipcRenderer.invoke('window:minimize'),
  windowMaximize: () => ipcRenderer.invoke('window:maximize'),
  windowClose: () => ipcRenderer.invoke('window:close'),
  windowIsMaximized: () => ipcRenderer.invoke('window:isMaximized'),
}

contextBridge.exposeInMainWorld('electronAPI', api)
