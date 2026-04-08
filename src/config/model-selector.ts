/**
 * Maoqiu Claude — Model 选择器
 * 根据 provider 和需求（vision、上下文长度等）选择最合适的模型
 */

import log from 'electron-log'
import { getModels, getModelById, getModelsByProvider } from './index.js'
import { providerSupportsVision, getBestAvailableProvider } from './provider-selector.js'
import type { ModelConfig } from './index.js'

export interface ModelInfo {
  config: ModelConfig
  isAvailable: boolean
  isVisionCapable: boolean
  contextWindow: number
}

/**
 * 获取所有模型的详细信息
 */
export function listModels(): ModelInfo[] {
  return getModels().map(config => ({
    config,
    isAvailable: true,
    isVisionCapable: config.vision,
    contextWindow: config.contextWindow,
  }))
}

/**
 * 获取指定 provider 下的所有模型
 */
export function listModelsByProvider(providerId: string): ModelInfo[] {
  return getModelsByProvider(providerId).map(config => ({
    config,
    isAvailable: true,
    isVisionCapable: config.vision,
    contextWindow: config.contextWindow,
  }))
}

/**
 * 根据 ID 获取模型详情
 */
export function getModelInfo(modelId: string): ModelInfo | null {
  const config = getModelById(modelId)
  if (!config) return null
  return {
    config,
    isAvailable: true,
    isVisionCapable: config.vision,
    contextWindow: config.contextWindow,
  }
}

/**
 * 从 provider 中自动选择最佳模型
 * - 如果需要 vision，自动选第一个 vision 模型
 * - 否则选 defaultModel
 */
export function selectModelForProvider(
  providerId: string,
  options: { requireVision?: boolean } = {},
): ModelInfo | null {
  const models = listModelsByProvider(providerId)

  if (models.length === 0) {
    log.warn(`[ModelSelector] provider ${providerId} 没有配置模型`)
    return null
  }

  if (options.requireVision) {
    const visionModels = models.filter(m => m.isVisionCapable)
    if (visionModels.length === 0) {
      log.warn(`[ModelSelector] provider ${providerId} 没有 vision 模型`)
      return null
    }
    return visionModels[0]
  }

  // 返回 defaultModel
  const provider = require('./index.js').getProviderById(providerId)
  const defaultModelId = provider?.defaultModel ?? ''
  const defaultModel = models.find(m => m.config.id === defaultModelId)
  return defaultModel ?? models[0]
}

/**
 * 全局选择最佳模型（考虑 provider 优先级）
 * 用于没有明确指定模型时的自动选择
 */
export function selectBestGlobalModel(options: {
  requireVision?: boolean
  maxContextWindow?: number
} = {}): ModelInfo | null {
  const bestProvider = getBestAvailableProvider()
  if (!bestProvider) return null

  const model = selectModelForProvider(bestProvider.config.id, {
    requireVision: options.requireVision,
  })

  if (!model) return null

  // 如果设置了最大上下文窗口限制
  if (options.maxContextWindow && model.contextWindow > options.maxContextWindow) {
    // 尝试找同 provider 下更小的模型
    const smaller = listModelsByProvider(bestProvider.config.id)
      .find(m => m.contextWindow <= options.maxContextWindow)
    return smaller ?? model
  }

  return model
}

/**
 * 判断模型是否为 Vision 模型（支持图片输入）
 */
export function isVisionModel(modelId: string): boolean {
  const info = getModelInfo(modelId)
  return info?.isVisionCapable ?? false
}

/**
 * 判断模型是否支持流式输出
 * 当前所有模型都支持流式，这里留扩展用
 */
export function modelSupportsStreaming(modelId: string): boolean {
  // 所有已知模型都支持流式
  return true
}

/**
 * 获取模型对应的 provider ID
 */
export function getModelProvider(modelId: string): string | null {
  const info = getModelInfo(modelId)
  return info?.config.provider ?? null
}

/**
 * 获取模型的显示名称
 */
export function getModelDisplayName(modelId: string): string {
  const info = getModelInfo(modelId)
  return info?.config.name ?? modelId
}

/**
 * 构建模型选择菜单数据（用于 UI 下拉列表）
 * 按 provider 分组
 */
export function buildModelMenuData(): Array<{
  providerId: string
  providerName: string
  models: Array<{ id: string; name: string; description: string; vision: boolean }>
}> {
  const providers = require('./index.js').getProviders()
  const models = getModels()

  return providers
    .filter(p => p.enabled)
    .map(provider => ({
      providerId: provider.id,
      providerName: provider.name,
      models: models
        .filter(m => m.provider === provider.id)
        .map(m => ({
          id: m.id,
          name: m.name,
          description: m.description,
          vision: m.vision,
        })),
    }))
    .filter(group => group.models.length > 0)
}

/**
 * 验证模型与 provider 的匹配关系
 */
export function validateModelForProvider(modelId: string, providerId: string): boolean {
  const model = getModelById(modelId)
  if (!model) return false
  return model.provider === providerId
}
