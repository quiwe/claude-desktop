/**
 * Maoqiu Claude — 配置模块统一导出
 *
 * 使用方式：
 * import { initConfig, getAppConfig, ... } from '../config'
 *
 * 注意：在 Electron main 进程中使用，需要先调用 initConfig()
 */

// ─── 核心加载器 ─────────────────────────────────────────────────────────────
export {
  initConfig,
  getAppConfig,
  getModels,
  getModelById,
  getModelsByProvider,
  getProviders,
  getProviderById,
  getEnabledProviders,
  getUiConfig,
  getTools,
  getPermissions,
  getWorkspacePath,
  getSkillsPath,
  getWorkspaceFile,
  checkWorkspaceIntegrity,
  reloadConfig,
} from './config/index.js'

export type { AppConfig, ModelConfig, ProviderConfig, UiConfig, ToolConfig, PermissionsConfig } from './config/index.js'

// ─── Auth 安全读取 ──────────────────────────────────────────────────────────
export {
  loadAuth,
  getApiKey,
  getAuthHeader,
  getMinMaxGroupId,
  getLocalProviderUrl,
  updateAuth,
  isProviderConfigured,
} from './config/auth.js'

// ─── Workspace 提示词拼接 ─────────────────────────────────────────────────
export {
  loadWorkspaceFiles,
  buildSystemPrompt,
  buildSimpleSystemPrompt,
  appendToMemory,
  initWorkspace,
} from './config/workspace.js'

export type { SystemPromptParts } from './config/workspace.js'

// ─── Provider 选择器 ────────────────────────────────────────────────────────
export {
  listProviders,
  getActiveProviders,
  getProviderInfo,
  getBestAvailableProvider,
  isLocalProvider,
  getProviderBaseUrl,
  buildRequestHeaders,
  buildRequestUrl,
  getStreamEndpoint,
  providerSupportsTools,
  providerSupportsVision,
  getApiFormat,
} from './config/provider-selector.js'

export type { ProviderInfo, ApiFormat } from './config/provider-selector.js'

// ─── Model 选择器 ─────────────────────────────────────────────────────────
export {
  listModels,
  listModelsByProvider,
  getModelInfo,
  selectModelForProvider,
  selectBestGlobalModel,
  isVisionModel,
  modelSupportsStreaming,
  getModelProvider,
  getModelDisplayName,
  buildModelMenuData,
  validateModelForProvider,
} from './config/model-selector.js'

export type { ModelInfo } from './config/model-selector.js'

// ─── 使用示例 ─────────────────────────────────────────────────────────────
export { chatRequest, setupConfigInMain } from './config/usage-example.js'
