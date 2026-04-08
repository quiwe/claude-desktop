/**
 * Maoqiu Claude — Provider 选择器
 * 根据优先级和配置状态选择最合适的 provider
 */

import log from 'electron-log'
import { getProviders, getProviderById } from './index.js'
import { getApiKey, getAuthHeader, isProviderConfigured } from './auth.js'
import type { ProviderConfig } from './index.js'

export interface ProviderInfo {
  config: ProviderConfig
  isConfigured: boolean
  apiKey: string
  authHeader: Record<string, string>
  activeModels: string[]
}

/**
 * 获取所有 provider 的详细信息
 */
export function listProviders(): ProviderInfo[] {
  return getProviders().map(config => {
    const isConfigured = isProviderConfigured(config.id)
    const apiKey = getApiKey(config.id)
    const authHeader = getAuthHeader(config.id)

    return {
      config,
      isConfigured,
      apiKey,
      authHeader,
      activeModels: config.models,
    }
  })
}

/**
 * 获取已启用且已配置的 provider 列表
 */
export function getActiveProviders(): ProviderInfo[] {
  return listProviders().filter(p => p.config.enabled && p.isConfigured)
}

/**
 * 根据 ID 获取单个 provider 详情
 */
export function getProviderInfo(providerId: string): ProviderInfo | null {
  const config = getProviderById(providerId)
  if (!config) return null

  return {
    config,
    isConfigured: isProviderConfigured(providerId),
    apiKey: getApiKey(providerId),
    authHeader: getAuthHeader(providerId),
    activeModels: config.models,
  }
}

/**
 * 按优先级排序获取最优先的可用 provider
 * 优先级相同时，优先选择已配置的
 */
export function getBestAvailableProvider(): ProviderInfo | null {
  const active = getActiveProviders()

  if (active.length === 0) {
    log.warn('[ProviderSelector] 没有可用 provider')
    return null
  }

  // 按优先级降序排序，优先级相同则已配置的优先
  active.sort((a, b) => {
    if (a.config.priority !== b.config.priority) {
      return b.config.priority - a.config.priority
    }
    return a.isConfigured && !b.isConfigured ? -1 : 0
  })

  const best = active[0]
  log.info('[ProviderSelector] 最优 provider:', best.config.id, best.config.name)
  return best
}

/**
 * 判断是否使用本地 provider
 */
export function isLocalProvider(providerId: string): boolean {
  const config = getProviderById(providerId)
  return config?.type === 'local'
}

/**
 * 获取 provider 的完整 API URL
 * 本地 provider 优先使用 auth.json 中配置的 baseUrl（覆盖默认）
 */
export function getProviderBaseUrl(providerId: string): string {
  const config = getProviderById(providerId)
  if (!config) return ''

  if (config.type === 'local') {
    const { getLocalProviderUrl } = require('./auth.js')
    if (providerId === 'ollama') return getLocalProviderUrl('ollama')
    if (providerId === 'lmstudio') return getLocalProviderUrl('lmstudio')
    if (providerId === 'openai-compatible') return getLocalProviderUrl('openai-compatible')
  }

  return config.baseUrl
}

/**
 * 为指定 provider 构建请求头
 */
export function buildRequestHeaders(providerId: string, extraHeaders: Record<string, string> = {}): Record<string, string> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...extraHeaders,
  }

  const authHeader = getAuthHeader(providerId)
  Object.assign(headers, authHeader)

  // MiniMax 特殊处理：需要 group_id 参数
  if (providerId === 'minimax') {
    const { getMinMaxGroupId } = require('./auth.js')
    const groupId = getMinMaxGroupId()
    if (groupId) {
      // groupId 会通过 query 参数传入，不在 header 中
    }
  }

  return headers
}

/**
 * 获取 provider 的请求 URL（支持 path 参数追加）
 */
export function buildRequestUrl(providerId: string, path: string): string {
  const baseUrl = getProviderBaseUrl(providerId)
  const base = baseUrl.endsWith('/') ? baseUrl.slice(0, -1) : baseUrl
  const p = path.startsWith('/') ? path : `/${path}`
  return `${base}${p}`
}

/**
 * 获取 provider 的流式 endpoint
 * 不同 provider 的流式接口路径可能不同
 */
export function getStreamEndpoint(providerId: string, model: string): string {
  switch (providerId) {
    case 'anthropic':
      return '/v1/messages'
    case 'minimax':
      return '/v1/text/chatcompletion_v2'
    case 'ollama':
    case 'lmstudio':
    case 'openai-compatible':
      return '/chat/completions'
    case 'openai':
    case 'openrouter':
      return '/chat/completions'
    default:
      return '/chat/completions'
  }
}

/**
 * 判断 provider 是否支持工具调用（Tool Use）
 */
export function providerSupportsTools(providerId: string): boolean {
  const noToolProviders = ['minimax', 'ollama', 'lmstudio', 'openai-compatible']
  return !noToolProviders.includes(providerId)
}

/**
 * 判断 provider 是否支持图片输入
 */
export function providerSupportsVision(providerId: string): boolean {
  const visionProviders = ['anthropic', 'openai', 'minimax']
  return visionProviders.includes(providerId)
}

/**
 * 获取 provider 的 API 格式（用于构建请求体）
 */
export type ApiFormat = 'openai' | 'anthropic' | 'ollama'

export function getApiFormat(providerId: string): ApiFormat {
  switch (providerId) {
    case 'anthropic': return 'anthropic'
    case 'ollama': return 'ollama'
    default: return 'openai'
  }
}
