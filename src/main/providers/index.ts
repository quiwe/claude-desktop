import { LocalProvider, LocalProviderConfig, ProviderConnectionResult, ChatMessage, StreamChunk } from './types.js'
import { OllamaProvider } from './ollama.js'
import { LMStudioProvider } from './lmstudio.js'

// Registry — add new providers here
function createProvider(config: LocalProviderConfig): LocalProvider | null {
  switch (config.id) {
    case 'ollama': return new OllamaProvider(config)
    case 'lmstudio': return new LMStudioProvider(config)
    default: return null
  }
}

export interface ActiveProvider {
  provider: LocalProvider
  config: LocalProviderConfig
}

export function getActiveProvider(localConfig: LocalProviderConfig): ActiveProvider | null {
  if (!localConfig.enabled) return null
  const provider = createProvider(localConfig)
  if (!provider) return null
  return { provider, config: localConfig }
}

export function listProviderCapabilities(id: string): { supportsSystemPrompt: boolean; supportsApiKey: boolean } {
  switch (id) {
    case 'ollama': return { supportsSystemPrompt: true, supportsApiKey: false }
    case 'lmstudio': return { supportsSystemPrompt: true, supportsApiKey: true }
    default: return { supportsSystemPrompt: true, supportsApiKey: true }
  }
}

export { type LocalProvider, type LocalProviderConfig, type ProviderConnectionResult, type ChatMessage, type StreamChunk }
