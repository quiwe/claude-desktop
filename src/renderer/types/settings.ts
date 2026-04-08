/**
 * Maoqiu Claude — 前端设置页数据结构定义
 * 对应 renderer 端设置面板所需的所有类型
 * 与 src/config/*.json 配置体系对应
 */

// ─── App Settings（主设置）────────────────────────────────────────────────

export interface AppSettings {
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

export interface LocalProviderConfig {
  id: LocalProviderId
  baseUrl: string
  apiKey: string
  model: string
  enabled: boolean
}

export type LocalProviderId = 'ollama' | 'lmstudio' | 'openai-compatible'

// ─── Provider Settings ─────────────────────────────────────────────────────

export interface ProviderSettings {
  id: string
  name: string
  type: 'remote' | 'local'
  baseUrl: string
  authType: 'api_key' | 'bearer' | 'none'
  /** 环境变量名（如 ANTHROPIC_API_KEY） */
  envKey: string
  /** 此 provider 下配置的模型列表 */
  models: string[]
  enabled: boolean
  defaultModel: string
  priority: number
  description: string
  /** 认证信息（仅内存使用，不持久化） */
  auth?: ProviderAuth
}

export interface ProviderAuth {
  apiKey: string
  groupId?: string  // MiniMax 专用
}

// ─── UI Settings ──────────────────────────────────────────────────────────

export interface UiSettings {
  themeMode: 'dark' | 'light'
  fontSize: number
  accentColor: string
  sidebarCollapsible: boolean
  sidebarCollapsed: boolean
  composerPlaceholder: string
  showUploadButton: boolean
  showSkillButton: boolean
  showModelSelector: boolean
  showTokenCount: boolean
}

// ─── Skill Settings ────────────────────────────────────────────────────────

export interface SkillSetting {
  name: string
  enabled: boolean
}

export type SkillSettings = Record<string, boolean> // skill name → enabled

// ─── Session / Conversation ──────────────────────────────────────────────

export interface SessionSummary {
  id: string
  title: string
  createdAt: number
  updatedAt: number
  tags?: string[]
  pinned?: boolean
  modelId?: string
  providerId?: string
  read?: boolean
  messageCount: number
}

export interface SessionDetail {
  id: string
  title: string
  messages: ChatMessage[]
  createdAt: number
  updatedAt: number
  tags?: string[]
  pinned?: boolean
  modelId?: string
  providerId?: string
}

export interface ChatMessage {
  id: string
  role: 'user' | 'assistant'
  content: string
  timestamp: number
  isError?: boolean
  attachments?: FileAttachment[]
  skillSaveable?: SkillDefinition
}

export interface FileAttachment {
  id: string
  name: string
  type: 'text' | 'image'
  size: number
  content?: string    // text content
  dataUrl?: string    // image base64
  path?: string
  mimeType?: string
}

// ─── Prompt Library ────────────────────────────────────────────────────────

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

export interface PromptVariable {
  name: string
  description?: string
  default?: string
  required: boolean
}

// ─── Skills ───────────────────────────────────────────────────────────────

export interface SkillDefinition {
  name: string
  description: string
  instruction: string
  tags: string[]
  triggers: SkillTrigger[]
  priority: number
  hidden: boolean
}

export interface SkillTrigger {
  keyword?: string
  regex?: string
  field?: 'content' | 'tags' | 'any'
}

export interface SkillMeta {
  name: string
  description: string
  priority: number
  tags: string[]
  hidden: boolean
  multiEnable: boolean
}

// ─── Settings Form Sections ────────────────────────────────────────────────

export type SettingsSection =
  | 'general'
  | 'provider'
  | 'local-model'
  | 'appearance'
  | 'skills'
  | 'shortcuts'
  | 'about'

export interface SettingsFormState {
  // General
  claudeCliPath: string
  envConfig: string
  streamSpeed: 'fast' | 'normal'
  autoSave: boolean
  restoreSession: boolean

  // Provider
  activeProviderId: string
  minimaxApiKey: string
  minimaxGroupId: string
  openaiApiKey: string
  anthropicApiKey: string
  openrouterApiKey: string

  // Local Model
  localProviderType: LocalProviderId
  localBaseUrl: string
  localApiKey: string
  localModel: string

  // Appearance
  themeMode: 'dark' | 'light'
  fontSize: number
  accentColor: string

  // Skills
  skillSettings: SkillSettings

  // About
  appVersion: string
}

// ─── Settings Page Actions ─────────────────────────────────────────────────

export interface SettingsActions {
  // Provider
  testProvider: (providerId: string) => Promise<{ ok: boolean; error?: string }>
  listProviderModels: (providerId: string) => Promise<{ ok: boolean; models?: string[]; error?: string }>

  // Local Model
  testLocalConnection: (config: LocalProviderConfig) => Promise<{ ok: boolean; error?: string }>
  listLocalModels: (config: LocalProviderConfig) => Promise<{ ok: boolean; models?: string[]; error?: string }>
  detectCliPath: (path: string) => Promise<{ found: boolean; version?: string }>

  // Save
  saveSettings: (patch: Partial<AppSettings>) => Promise<AppSettings>
  resetSettings: () => Promise<AppSettings>

  // Skills
  saveSkill: (skill: SkillDefinition) => Promise<{ ok: boolean; error?: string }>
  reloadSkills: () => Promise<string[]>
  updateSkillSettings: (settings: SkillSettings) => Promise<SkillSettings>

  // App
  getAppInfo: () => Promise<AppInfo>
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

// ─── Form Validation ──────────────────────────────────────────────────────

export interface ValidationError {
  field: string
  message: string
}

export type SettingsValidator = (
  state: SettingsFormState,
) => ValidationError[]

export const defaultFormState: SettingsFormState = {
  claudeCliPath: '/opt/homebrew/bin/claude',
  envConfig: '',
  streamSpeed: 'normal',
  autoSave: true,
  restoreSession: true,
  activeProviderId: 'minimax',
  minimaxApiKey: '',
  minimaxGroupId: '',
  openaiApiKey: '',
  anthropicApiKey: '',
  openrouterApiKey: '',
  localProviderType: 'ollama',
  localBaseUrl: 'http://127.0.0.1:11434/v1',
  localApiKey: '',
  localModel: '',
  themeMode: 'dark',
  fontSize: 14,
  accentColor: '#3b82f6',
  skillSettings: {},
}

// ─── 辅助函数 ──────────────────────────────────────────────────────────────

export function isLocalProvider(providerId: string): boolean {
  return ['ollama', 'lmstudio', 'openai-compatible'].includes(providerId)
}

export function isRemoteProvider(providerId: string): boolean {
  return ['anthropic', 'openai', 'minimax', 'openrouter'].includes(providerId)
}

export function buildLocalProviderConfig(form: SettingsFormState): LocalProviderConfig {
  const baseUrls: Record<LocalProviderId, string> = {
    ollama: 'http://127.0.0.1:11434/v1',
    lmstudio: 'http://127.0.0.1:1234/v1',
    'openai-compatible': 'http://127.0.0.1:8080/v1',
  }
  return {
    id: form.localProviderType,
    baseUrl: form.localBaseUrl || baseUrls[form.localProviderType],
    apiKey: form.localApiKey,
    model: form.localModel,
    enabled: true,
  }
}
