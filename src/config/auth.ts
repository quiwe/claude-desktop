/**
 * Maoqiu Claude — Auth 安全读取模块
 * 从 secrets/auth.json 安全读取 API Key，不输出到日志
 */

import fs from 'fs'
import path from 'path'
import log from 'electron-log'
import { app } from 'electron'

interface AuthConfig {
  anthropic: { apiKey: string; enabled: boolean }
  openai: { apiKey: string; enabled: boolean }
  minimax: { apiKey: string; groupId: string; enabled: boolean }
  openrouter: { apiKey: string; enabled: boolean }
  local: {
    ollama: { baseUrl: string; apiKey: string; enabled: boolean }
    lmstudio: { baseUrl: string; apiKey: string; enabled: boolean }
    openaiCompatible: { baseUrl: string; apiKey: string; enabled: boolean }
  }
}

function getSecretsPath(): string {
  if (app.isPackaged) {
    return path.join(app.getPath('userData'), 'secrets', 'auth.json')
  }
  return path.join(app.getAppPath(), 'secrets', 'auth.json')
}

function defaultAuth(): AuthConfig {
  return {
    anthropic: { apiKey: '', enabled: false },
    openai: { apiKey: '', enabled: false },
    minimax: { apiKey: '', groupId: '', enabled: true },
    openrouter: { apiKey: '', enabled: false },
    local: {
      ollama: { baseUrl: 'http://127.0.0.1:11434/v1', apiKey: '', enabled: false },
      lmstudio: { baseUrl: 'http://127.0.0.1:1234/v1', apiKey: '', enabled: false },
      openaiCompatible: { baseUrl: 'http://127.0.0.1:8080/v1', apiKey: '', enabled: false },
    },
  }
}

let _auth: AuthConfig | null = null

/**
 * 安全加载 auth.json
 * 失败时返回默认空配置，不抛出异常
 */
export function loadAuth(): AuthConfig {
  if (_auth) return _auth

  const filePath = getSecretsPath()

  // 如果文件不存在，创建默认模板
  if (!fs.existsSync(filePath)) {
    const dir = path.dirname(filePath)
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true })
    }
    fs.writeFileSync(filePath, JSON.stringify(defaultAuth(), null, 2), 'utf-8')
    log.info('[Auth] auth.json 不存在，已创建默认模板:', filePath)
    _auth = defaultAuth()
    return _auth
  }

  try {
    const raw = fs.readFileSync(filePath, 'utf-8')
    const parsed = JSON.parse(raw) as AuthConfig
    _auth = parsed
    log.info('[Auth] auth.json 加载成功')
    return _auth
  } catch (err) {
    log.error('[Auth] auth.json 解析失败，使用默认空配置:', err)
    _auth = defaultAuth()
    return _auth
  }
}

/**
 * 获取指定 provider 的 API Key
 * 注意：此方法的返回值不应出现在日志中
 */
export function getApiKey(providerId: string): string {
  const auth = loadAuth()
  switch (providerId) {
    case 'anthropic': return auth.anthropic.apiKey
    case 'openai': return auth.openai.apiKey
    case 'minimax': return auth.minimax.apiKey
    case 'openrouter': return auth.openrouter.apiKey
    case 'ollama': return auth.local.ollama.apiKey
    case 'lmstudio': return auth.local.lmstudio.apiKey
    case 'openai-compatible': return auth.local.openaiCompatible.apiKey
    default: return ''
  }
}

/**
 * 获取指定 provider 的认证头
 * 返回格式：{ Authorization: 'Bearer xxx' } 或空对象
 */
export function getAuthHeader(providerId: string): Record<string, string> {
  const key = getApiKey(providerId)
  if (!key) return {}

  const provider = getProviderAuthType(providerId)
  if (provider === 'bearer') {
    return { Authorization: `Bearer ${key}` }
  }
  if (provider === 'api_key') {
    return { Authorization: `Bearer ${key}` }
  }
  return {}
}

function getProviderAuthType(providerId: string): 'bearer' | 'api_key' | 'none' {
  if (providerId === 'ollama' || providerId === 'lmstudio') return 'none'
  if (providerId === 'anthropic') return 'bearer'
  return 'bearer'
}

/**
 * 获取 MiniMax 专属的 groupId
 */
export function getMinMaxGroupId(): string {
  const auth = loadAuth()
  return auth.minimax.groupId ?? ''
}

/**
 * 获取本地 provider 的基础 URL
 */
export function getLocalProviderUrl(providerId: 'ollama' | 'lmstudio' | 'openai-compatible'): string {
  const auth = loadAuth()
  switch (providerId) {
    case 'ollama': return auth.local.ollama.baseUrl
    case 'lmstudio': return auth.local.lmstudio.baseUrl
    case 'openai-compatible': return auth.local.openaiCompatible.baseUrl
    default: return ''
  }
}

/**
 * 更新 auth.json 中的某个 provider 的配置
 */
export function updateAuth(providerId: string, patch: Partial<Record<string, string | boolean>>): boolean {
  try {
    const filePath = getSecretsPath()
    const auth = loadAuth()

    switch (providerId) {
      case 'anthropic':
        if (patch.apiKey !== undefined) auth.anthropic.apiKey = patch.apiKey as string
        if (patch.enabled !== undefined) auth.anthropic.enabled = patch.enabled as boolean
        break
      case 'openai':
        if (patch.apiKey !== undefined) auth.openai.apiKey = patch.apiKey as string
        if (patch.enabled !== undefined) auth.openai.enabled = patch.enabled as boolean
        break
      case 'minimax':
        if (patch.apiKey !== undefined) auth.minimax.apiKey = patch.apiKey as string
        if (patch.groupId !== undefined) auth.minimax.groupId = patch.groupId as string
        if (patch.enabled !== undefined) auth.minimax.enabled = patch.enabled as boolean
        break
      case 'openrouter':
        if (patch.apiKey !== undefined) auth.openrouter.apiKey = patch.apiKey as string
        if (patch.enabled !== undefined) auth.openrouter.enabled = patch.enabled as boolean
        break
      case 'ollama':
        if (patch.baseUrl !== undefined) auth.local.ollama.baseUrl = patch.baseUrl as string
        if (patch.apiKey !== undefined) auth.local.ollama.apiKey = patch.apiKey as string
        if (patch.enabled !== undefined) auth.local.ollama.enabled = patch.enabled as boolean
        break
      case 'lmstudio':
        if (patch.baseUrl !== undefined) auth.local.lmstudio.baseUrl = patch.baseUrl as string
        if (patch.apiKey !== undefined) auth.local.lmstudio.apiKey = patch.apiKey as string
        if (patch.enabled !== undefined) auth.local.lmstudio.enabled = patch.enabled as boolean
        break
      case 'openai-compatible':
        if (patch.baseUrl !== undefined) auth.local.openaiCompatible.baseUrl = patch.baseUrl as string
        if (patch.apiKey !== undefined) auth.local.openaiCompatible.apiKey = patch.apiKey as string
        if (patch.enabled !== undefined) auth.local.openaiCompatible.enabled = patch.enabled as boolean
        break
      default:
        return false
    }

    fs.writeFileSync(filePath, JSON.stringify(auth, null, 2), 'utf-8')
    _auth = auth // 更新缓存
    log.info(`[Auth] 更新完成: ${providerId}`)
    return true
  } catch (err) {
    log.error('[Auth] 更新失败:', err)
    return false
  }
}

/**
 * 检查指定 provider 是否已配置（API Key 非空）
 */
export function isProviderConfigured(providerId: string): boolean {
  const key = getApiKey(providerId)
  if (providerId === 'minimax') {
    return Boolean(key) // MiniMax 只需要 API Key（groupId 可选）
  }
  if (providerId === 'ollama' || providerId === 'lmstudio') {
    return true // 本地 provider 不需要 key
  }
  return Boolean(key)
}
