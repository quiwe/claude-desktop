export type LocalProviderId = 'ollama' | 'lmstudio' | 'openai-compatible'

export interface LocalProviderConfig {
  id: LocalProviderId
  baseUrl: string
  apiKey: string
  model: string
  enabled: boolean
}

export interface Settings {
  claudeCliPath: string
  apiKey: string
  model: string
  systemPrompt: string
  theme: 'dark' | 'light'
  fontSize: number
  streamSpeed: 'fast' | 'normal'
  envConfig: string
  localProvider: LocalProviderConfig
}

export type AttachedFileType = 'text' | 'image'

export interface SkillData {
  name: string
  description: string
  instruction: string
  tags: string[]
  triggers: Array<{ keyword?: string; regex?: string; field?: 'content' | 'tags' | 'any' }>
  priority: number
  hidden: boolean
}

export interface AttachedFile {
  id: string
  name: string
  type: AttachedFileType
  size: number
  /** text files: raw content to send */
  content?: string
  /** image files: data URL (data:image/...;base64,...) */
  dataUrl?: string
  /** absolute local path for reading */
  path?: string
  mimeType?: string
}

export interface Message {
  id: string
  role: 'user' | 'assistant'
  content: string
  timestamp: number
  isError?: boolean
  attachments?: AttachedFile[]
  skillSaveable?: SkillData
}

export interface Conversation {
  id: string
  title: string
  messages: Message[]
  createdAt: number
  updatedAt: number
}

export interface LogEntry {
  id: string
  level: 'info' | 'warning' | 'error'
  text: string
  timestamp: number
}

export interface SystemMessage {
  id: string
  type: 'error' | 'warning' | 'info'
  message: string
  detail?: string
  timestamp: number
}

export interface ElectronAPI {
  sendMessage: (prompt: string, attachments?: AttachedFile[]) => void
  cancelMessage: () => void
  onAssistantDelta: (callback: (content: string) => void) => () => void
  onAssistantDone: (callback: (data: { exitCode: number }) => void) => () => void
  onError: (callback: (data: { message: string }) => void) => () => void
  onStatus: (callback: (data: { text: string; level: string }) => void) => () => void
  onLog: (callback: (entry: LogEntry) => void) => () => void
  onSettingsChanged: (callback: (settings: Settings) => void) => () => void
  getSettings: () => Promise<Settings>
  setSettings: (settings: Partial<Settings>) => Promise<Settings>
  resetSettings: () => Promise<Settings>
  getConversations: () => Promise<Conversation[]>
  saveConversations: (conversations: Conversation[]) => Promise<void>
  conversationExport: (sessionId: string) => Promise<{ ok: boolean; error?: string; path?: string }>
  checkCliPath: (path: string) => Promise<{ found: boolean; version?: string }>
  listModels: (envConfig: string) => Promise<{ models?: string[]; error?: string }>
  testLocalConnection: (config: LocalProviderConfig) => Promise<{ ok: boolean; error?: string }>
  listLocalModels: (config: LocalProviderConfig) => Promise<{ ok: boolean; models?: string[]; error?: string }>
  pickFiles: (options?: { types?: string[] }) => Promise<AttachedFile[]>
  readFileContent: (file: AttachedFile) => Promise<AttachedFile>
  getAllSkills: () => Promise<Array<{ name: string; description: string; priority: number; tags: string[]; hidden: boolean; multiEnable: boolean }>>
  reloadSkills: () => Promise<string[]>
  explainSkills: (prompt: string) => Promise<string>
  getSkillSettings: () => Promise<Record<string, boolean>>
  setSkillSettings: (settings: Record<string, boolean>) => Promise<Record<string, boolean>>
  onActiveSkills: (callback: (names: string[]) => void) => () => void
  windowMinimize: () => Promise<void>
  windowMaximize: () => Promise<void>
  windowClose: () => Promise<void>
  windowIsMaximized: () => Promise<boolean>
  saveSkill: (skill: SkillData) => Promise<{ ok: boolean; error?: string }>
  importSkillFromGithub: (url: string) => Promise<{
    ok: boolean
    error?: string
    skills?: Array<{
      name: string
      description: string
      instruction: string
      format: string
      zipBase64?: string
      rawUrl?: string
    }>
    owner?: string
    repo?: string
  }>
  // Session
  sessionList: () => Promise<SessionMeta[]>
  sessionGet: (id: string) => Promise<Conversation | null>
  sessionGetActive: () => Promise<Conversation | null>
  sessionSetActive: (id: string) => Promise<boolean>
  sessionCreate: (override?: Partial<Conversation>) => Promise<Conversation>
  sessionDelete: (id: string) => Promise<boolean>
  sessionClear: () => Promise<void>
  sessionSearch: (query: string) => Promise<SessionMeta[]>
  // Message
  messageAppend: (sessionId: string, message: Message) => Promise<boolean>
  messagePatchLast: (sessionId: string, patch: Partial<Message>) => Promise<boolean>
  messagePopLast: (sessionId: string) => Promise<boolean>
  // Draft
  draftSave: (sessionId: string, content: string) => Promise<boolean>
  draftLoad: (sessionId: string) => Promise<string>
  draftClear: (sessionId: string) => Promise<boolean>
  // Snapshot
  snapshotSave: (sessionId: string, messages: Message[]) => Promise<boolean>
  snapshotGet: () => Promise<Snapshot | null>
  snapshotRestore: () => Promise<Conversation | null>
  snapshotClear: () => Promise<boolean>
  // Prompt Library
  promptList: () => Promise<PromptTemplate[]>
  promptByCategory: (category: string) => Promise<PromptTemplate[]>
  promptGet: (id: string) => Promise<PromptTemplate | null>
  promptCreate: (patch: Omit<PromptTemplate, 'id' | 'builtin' | 'order' | 'createdAt' | 'usageCount'>) => Promise<PromptTemplate>
  promptUpdate: (id: string, patch: Partial<PromptTemplate>) => Promise<PromptTemplate | null>
  promptDelete: (id: string) => Promise<boolean>
  promptRecent: (limit?: number) => Promise<PromptTemplate[]>
  promptUse: (id: string, variables?: Record<string, string>) => Promise<string | null>
  promptExtractVars: (content: string) => Promise<string[]>
  promptCategories: () => Promise<string[]>
  // Chat
  chatSend: (payload: ChatPayload) => Promise<boolean>
  chatCancel: () => Promise<boolean>
  chatCheckCli: (path: string) => Promise<{ found: boolean; version?: string }>
  // Provider
  providerTest: (config: LocalProviderConfig) => Promise<{ ok: boolean; error?: string }>
  providerListModels: (config: LocalProviderConfig) => Promise<{ ok: boolean; models?: string[]; error?: string }>
  // App
  appInfo: () => Promise<AppInfo>
  shellOpenExternal: (url: string) => Promise<void>
}

export interface SessionMeta {
  id: string
  title: string
  createdAt: number
  updatedAt: number
  tags?: string[]
  pinned?: boolean
  modelId?: string
  providerId?: string
  read?: boolean
}

export interface ChatPayload {
  prompt: string
  sessionId: string
  attachments?: AttachedFile[]
}

export interface Snapshot {
  sessionId: string
  messages: Message[]
  timestamp: number
}

export interface PromptTemplate {
  id: string
  name: string
  category: string
  description: string
  content: string
  tags: string[]
  builtin: boolean
  order: number
  createdAt: number
  usageCount: number
}

export interface AppInfo {
  version: string
  name: string
  platform: string
  arch: string
  electron: string
  chrome: string
  node: string
}

declare global {
  interface Window {
    electronAPI: ElectronAPI
  }
}
