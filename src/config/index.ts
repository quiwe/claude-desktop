/**
 * Maoqiu Claude 配置加载器
 * 负责加载所有 config/ 目录下的 JSON 配置，并提供类型安全的访问接口
 */

import fs from 'fs'
import path from 'path'
import { app } from 'electron'
import log from 'electron-log'

// ─── 类型定义 ────────────────────────────────────────────────────────────────

export interface AppConfig {
  app: {
    name: string
    version: string
    locale: string
    theme: 'dark' | 'light'
    fontSize: number
    fontFamily: string
    fontMono: string
  }
  window: {
    width: number
    height: number
    minWidth: number
    minHeight: number
    titleBarStyle: string
    frame: boolean
  }
  conversation: {
    autoSave: boolean
    saveIntervalMs: number
    maxHistory: number
    titleMaxLength: number
    enableSearch: boolean
  }
  streaming: {
    speed: 'fast' | 'normal'
    showTypingIndicator: boolean
  }
  logging: {
    level: string
    file: boolean
    console: boolean
    maxFileSize: number
  }
  startup: {
    checkUpdates: boolean
    restoreSession: boolean
    lastProvider: string
    lastModel: string
  }
  features: {
    fileUpload: boolean
    imagePreview: boolean
    rawPhotoSupport: boolean
    skillPanel: boolean
    promptPanel: boolean
    logPanel: boolean
  }
  paths: {
    workspace: string
    conversations: string
    skills: string
    logs: string
  }
}

export interface ModelConfig {
  id: string
  name: string
  provider: string
  vision: boolean
  contextWindow: number
  description: string
}

export interface ProviderConfig {
  id: string
  name: string
  type: 'remote' | 'local'
  baseUrl: string
  authType: 'api_key' | 'bearer' | 'none'
  envKey: string
  models: string[]
  enabled: boolean
  defaultModel: string
  priority: number
  description: string
}

export interface UiConfig {
  theme: {
    mode: 'dark' | 'light'
    accentColor: string
    accentHover: string
    accentSoft: string
    radius: { sm: string; md: string; lg: string }
  }
  colors: {
    dark: Record<string, string>
    light: Record<string, string>
  }
  fontSize: Record<string, number>
  layout: {
    sidebar: { width: number; collapsible: boolean; collapsedWidth: number }
    contentMaxWidth: number
    composerMaxHeight: number
    messageMaxWidth: string
  }
  animation: {
    duration: { fast: string; normal: string; slow: string }
    easing: string
  }
  composer: {
    showUploadButton: boolean
    showSkillButton: boolean
    showModelSelector: boolean
    showTokenCount: boolean
    placeholder: string
  }
  message: {
    showTimestamp: boolean
    showAvatar: boolean
    showCopyButton: boolean
    renderMarkdown: boolean
    renderMath: boolean
    maxDisplayLength: number
  }
  sidebar: {
    showSearch: boolean
    showNewChat: boolean
    showSettings: boolean
    sortBy: string
    sortOrder: string
    groupByDate: boolean
  }
}

export interface ToolConfig {
  id: string
  name: string
  description: string
  icon: string
  category: string
  enabledByDefault: boolean
}

export interface PermissionsConfig {
  version: string
  global: {
    allowNetwork: boolean
    allowFileRead: boolean
    allowFileWrite: boolean
    allowTerminal: boolean
    allowExternalLinks: boolean
    allowAnalytics: boolean
  }
  fileAccess: {
    allowedExtensions: string[]
    blockedPaths: string[]
    maxFileSizeBytes: number
    requireConfirmationForWrite: boolean
    workspaceRestricted: boolean
  }
  terminalAccess: {
    requireConfirmation: boolean
    allowedShells: string[]
    blockedCommands: string[]
    timeoutSeconds: number
    workingDirectory: string
  }
  networkAccess: {
    allowedHosts: string[]
    blockedHosts: string[]
    allowWebSocket: boolean
    maxRequestSizeBytes: number
  }
  providerPermissions: Record<string, {
    allowImageInput: boolean
    allowToolUse: boolean
    rateLimitRpm: number
  }>
  dangerousActions: {
    requireConfirmation: string[]
    alwaysBlocked: string[]
  }
}

// ─── 默认配置模板 ─────────────────────────────────────────────────────────────

function defaultAppConfig(): AppConfig {
  return {
    app: { name: 'Maoqiu Claude', version: '1.0.1', locale: 'zh-CN', theme: 'dark', fontSize: 14, fontFamily: 'ui-sans-serif, system-ui, -apple-system, sans-serif', fontMono: "'SF Mono', Menlo, monospace" },
    window: { width: 1200, height: 800, minWidth: 800, minHeight: 600, titleBarStyle: 'hiddenInset', frame: true },
    conversation: { autoSave: true, saveIntervalMs: 5000, maxHistory: 1000, titleMaxLength: 50, enableSearch: true },
    streaming: { speed: 'normal', showTypingIndicator: true },
    logging: { level: 'info', file: true, console: true, maxFileSize: 10485760 },
    startup: { checkUpdates: false, restoreSession: true, lastProvider: 'minimax', lastModel: '' },
    features: { fileUpload: true, imagePreview: true, rawPhotoSupport: true, skillPanel: true, promptPanel: true, logPanel: true },
    paths: { workspace: 'workspace/', conversations: 'conversations.json', skills: 'skills/', logs: 'logs/' },
  }
}

// ─── 配置加载器 ───────────────────────────────────────────────────────────────

function getBasePath(): string {
  if (app.isPackaged) {
    return path.join(process.resourcesPath, 'app.asar.unpacked')
  }
  return app.getAppPath()
}

function resolvePath(...segments: string[]): string {
  return path.join(getBasePath(), ...segments)
}

function loadJsonFile<T>(filePath: string, defaults: T): T {
  try {
    if (!fs.existsSync(filePath)) {
      log.warn(`[Config] 文件不存在，使用默认配置: ${filePath}`)
      return defaults
    }
    const raw = fs.readFileSync(filePath, 'utf-8')
    return JSON.parse(raw) as T
  } catch (err) {
    log.error(`[Config] 加载失败 ${filePath}:`, err)
    return defaults
  }
}

// ─── 单例状态 ────────────────────────────────────────────────────────────────

let _app: AppConfig | null = null
let _models: { models: ModelConfig[] } | null = null
let _providers: { providers: ProviderConfig[] } | null = null
let _ui: UiConfig | null = null
let _tools: { tools: ToolConfig[]; categories: Array<{ id: string; name: string; icon: string }> } | null = null
let _permissions: PermissionsConfig | null = null
let _initialized = false

// ─── 初始化 ─────────────────────────────────────────────────────────────────

/**
 * 加载所有配置文件
 * 启动时调用一次
 */
export function initConfig(): void {
  if (_initialized) return

  const configDir = resolvePath('config')

  log.info('[Config] 初始化配置目录:', configDir)

  _app = loadJsonFile(path.join(configDir, 'app.json'), defaultAppConfig())
  _models = loadJsonFile(path.join(configDir, 'models.json'), { models: [] })
  _providers = loadJsonFile(path.join(configDir, 'providers.json'), { providers: [] })
  _ui = loadJsonFile(path.join(configDir, 'ui.json'), {} as UiConfig)
  _tools = loadJsonFile(path.join(configDir, 'tools.json'), { tools: [], categories: [] })
  _permissions = loadJsonFile(path.join(configDir, 'permissions.json'), {} as PermissionsConfig)

  _initialized = true
  log.info('[Config] 初始化完成', {
    providers: _providers.providers.length,
    models: _models.models.length,
    tools: _tools.tools.length,
  })
}

// ─── Getter ─────────────────────────────────────────────────────────────────

export function getAppConfig(): AppConfig {
  if (!_initialized) initConfig()
  return _app ?? defaultAppConfig()
}

export function getModels(): ModelConfig[] {
  if (!_initialized) initConfig()
  return _models?.models ?? []
}

export function getModelById(id: string): ModelConfig | undefined {
  return getModels().find(m => m.id === id)
}

export function getModelsByProvider(providerId: string): ModelConfig[] {
  return getModels().filter(m => m.provider === providerId)
}

export function getProviders(): ProviderConfig[] {
  if (!_initialized) initConfig()
  return _providers?.providers ?? []
}

export function getProviderById(id: string): ProviderConfig | undefined {
  return getProviders().find(p => p.id === id)
}

export function getEnabledProviders(): ProviderConfig[] {
  return getProviders().filter(p => p.enabled)
}

export function getUiConfig(): UiConfig | null {
  if (!_initialized) initConfig()
  return _ui
}

export function getTools(): ToolConfig[] {
  if (!_initialized) initConfig()
  return _tools?.tools ?? []
}

export function getPermissions(): PermissionsConfig | null {
  if (!_initialized) initConfig()
  return _permissions
}

export function getWorkspacePath(): string {
  return resolvePath(getAppConfig().paths.workspace)
}

export function getSkillsPath(): string {
  return resolvePath(getAppConfig().paths.skills)
}

/**
 * 获取指定路径的 workspace 文件内容
 */
export function getWorkspaceFile(filename: string): string | null {
  const filePath = path.join(getWorkspacePath(), filename)
  try {
    if (!fs.existsSync(filePath)) return null
    return fs.readFileSync(filePath, 'utf-8')
  } catch {
    return null
  }
}

/**
 * 检查 workspace 目录是否完整
 */
export function checkWorkspaceIntegrity(): {
  complete: boolean
  missing: string[]
} {
  const required = ['IDENTITY.md', 'SOUL.md', 'AGENTS.md', 'USER.md', 'TOOLS.md', 'MEMORY.md']
  const workspacePath = getWorkspacePath()
  const missing: string[] = []

  for (const file of required) {
    if (!fs.existsSync(path.join(workspacePath, file))) {
      missing.push(file)
    }
  }

  return { complete: missing.length === 0, missing }
}

/**
 * 重载指定配置文件
 */
export function reloadConfig(name: 'app' | 'models' | 'providers' | 'ui' | 'tools' | 'permissions'): void {
  const configDir = resolvePath('config')
  switch (name) {
    case 'app':
      _app = loadJsonFile(path.join(configDir, 'app.json'), defaultAppConfig()); break
    case 'models':
      _models = loadJsonFile(path.join(configDir, 'models.json'), { models: [] }); break
    case 'providers':
      _providers = loadJsonFile(path.join(configDir, 'providers.json'), { providers: [] }); break
    case 'ui':
      _ui = loadJsonFile(path.join(configDir, 'ui.json'), {} as UiConfig); break
    case 'tools':
      _tools = loadJsonFile(path.join(configDir, 'tools.json'), { tools: [], categories: [] }); break
    case 'permissions':
      _permissions = loadJsonFile(path.join(configDir, 'permissions.json'), {} as PermissionsConfig); break
  }
  log.info(`[Config] 重载完成: ${name}`)
}
