// ─── Provider types ────────────────────────────────────────────────────────────

export type LocalProviderId = 'ollama' | 'lmstudio' | 'openai-compatible'

export interface LocalProviderConfig {
  id: LocalProviderId
  baseUrl: string
  apiKey: string
  model: string
  enabled: boolean
}

export interface ProviderConnectionResult {
  ok: boolean
  error?: string
  models?: string[]
}

export interface StreamChunk {
  content: string
  done: boolean
}

// Unified provider interface
export interface LocalProvider {
  readonly id: LocalProviderId
  readonly name: string

  // Test connectivity
  testConnection(): Promise<ProviderConnectionResult>

  // List available models
  listModels(): Promise<ProviderConnectionResult>

  // Non-streaming chat (not used directly in streaming mode)
  chat(messages: ChatMessage[], model: string): Promise<string>

  // Streaming chat — calls onChunk for each delta, returns when done
  streamChat(
    messages: ChatMessage[],
    model: string,
    onChunk: (chunk: StreamChunk) => void,
    onDone: () => void,
    onError: (err: string) => void,
  ): () => void // returns abort/cancel function

  // Normalize raw error to friendly message
  normalizeError(raw: string, statusCode?: number): string
}

export interface TextContentBlock {
  type: 'text'
  text: string
}

export interface ImageUrlContentBlock {
  type: 'image_url'
  image_url: { url: string }
}

export type ContentBlock = TextContentBlock | ImageUrlContentBlock

export interface ChatMessage {
  role: 'system' | 'user' | 'assistant'
  /** String for plain text, or array of content blocks (text + images) */
  content: string | ContentBlock[]
}
