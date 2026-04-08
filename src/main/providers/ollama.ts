import http from 'http'
import https from 'https'
import log from 'electron-log'
import { LocalProvider, LocalProviderConfig, ProviderConnectionResult, ChatMessage, StreamChunk } from './types.js'

const DEFAULT_URL = 'http://127.0.0.1:11434'

function makeClient(baseUrl: string) {
  const u = new URL(baseUrl)
  return u.protocol === 'https:' ? https : http
}

function friendlyError(raw: string, statusCode?: number): string {
  const lower = raw.toLowerCase()
  if (statusCode === 0 || lower.includes('econnrefused') || lower.includes('connect')) {
    return 'Ollama 服务未启动，请确保已在本地运行 Ollama'
  }
  if (lower.includes('timeout')) return '连接超时，请检查 Ollama 是否响应'
  if (lower.includes('model')) return '模型不存在，请在 Ollama 中先拉取该模型'
  if (lower.includes('abort')) return '请求已取消'
  return raw
}

export class OllamaProvider implements LocalProvider {
  readonly id = 'ollama' as const
  readonly name = 'Ollama'

  constructor(private config: LocalProviderConfig) {}

  private get baseUrl() {
    return this.config.baseUrl?.trim() || DEFAULT_URL
  }

  async testConnection(): Promise<ProviderConnectionResult> {
    return new Promise((resolve) => {
      const url = new URL('/api/tags', this.baseUrl)
      const client = makeClient(this.baseUrl)
      const req = client.request({
        hostname: url.hostname,
        port: url.port || (url.protocol === 'https:' ? 443 : 80),
        path: url.pathname,
        method: 'GET',
        timeout: 5000,
      }, (res) => {
        let body = ''
        res.on('data', (c: Buffer) => { body += c.toString() })
        res.on('end', () => {
          if (res.statusCode === 200) {
            resolve({ ok: true })
          } else {
            resolve({ ok: false, error: friendlyError(`HTTP ${res.statusCode}: ${body}`, res.statusCode) })
          }
        })
      })
      req.on('error', (err) => resolve({ ok: false, error: friendlyError(err.message) }))
      req.on('timeout', () => { req.destroy(); resolve({ ok: false, error: friendlyError('连接超时') }) })
      req.end()
    })
  }

  async listModels(): Promise<ProviderConnectionResult> {
    return new Promise((resolve) => {
      const url = new URL('/api/tags', this.baseUrl)
      const client = makeClient(this.baseUrl)
      const req = client.request({
        hostname: url.hostname,
        port: url.port || (url.protocol === 'https:' ? 443 : 80),
        path: url.pathname,
        method: 'GET',
        timeout: 8000,
      }, (res) => {
        let body = ''
        res.on('data', (c: Buffer) => { body += c.toString() })
        res.on('end', () => {
          if (res.statusCode !== 200) {
            resolve({ ok: false, error: friendlyError(`HTTP ${res.statusCode}: ${body}`, res.statusCode) })
            return
          }
          try {
            const data = JSON.parse(body)
            const models: string[] = (data.models || []).map((m: { name: string }) => m.name.split(':')[0])
            resolve({ ok: true, models })
          } catch {
            resolve({ ok: false, error: '响应格式解析失败' })
          }
        })
      })
      req.on('error', (err) => resolve({ ok: false, error: friendlyError(err.message) }))
      req.on('timeout', () => { req.destroy(); resolve({ ok: false, error: friendlyError('请求超时') }) })
      req.end()
    })
  }

  async chat(messages: ChatMessage[], model: string): Promise<string> {
    const body = JSON.stringify({
      model: model || 'llama3.2',
      messages,
      stream: false,
    })
    const url = new URL('/api/chat', this.baseUrl)
    const client = makeClient(this.baseUrl)

    return new Promise((resolve, reject) => {
      const req = client.request({
        hostname: url.hostname,
        port: url.port || 80,
        path: url.pathname,
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(body) },
        timeout: 60000,
      }, (res) => {
        let raw = ''
        res.on('data', (c: Buffer) => { raw += c.toString() })
        res.on('end', () => {
          if (res.statusCode !== 200) {
            reject(new Error(friendlyError(`HTTP ${res.statusCode}: ${raw}`, res.statusCode)))
            return
          }
          try {
            const data = JSON.parse(raw)
            resolve((data.message?.content) || '')
          } catch (e) {
            reject(e)
          }
        })
      })
      req.on('error', (err) => reject(new Error(friendlyError(err.message))))
      req.on('timeout', () => { req.destroy(); reject(new Error(friendlyError('请求超时'))) })
      req.write(body)
      req.end()
    })
  }

  streamChat(
    messages: ChatMessage[],
    model: string,
    onChunk: (chunk: StreamChunk) => void,
    onDone: () => void,
    onError: (err: string) => void,
  ): () => void {
    const modelId = model || 'llama3.2'
    const body = JSON.stringify({ model: modelId, messages, stream: true })
    const url = new URL('/api/chat', this.baseUrl)
    const client = makeClient(this.baseUrl)

    log.info(`[Ollama] POST ${url.toString()} model=${modelId}`)

    let aborted = false

    const req = client.request({
      hostname: url.hostname,
      port: url.port || 80,
      path: url.pathname,
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(body) },
    }, (res) => {
      if (aborted) return

      if (res.statusCode !== 200) {
        let raw = ''
        res.on('data', (c: Buffer) => { raw += c.toString() })
        res.on('end', () => {
          log.error(`[Ollama] HTTP ${res.statusCode}: ${raw}`)
          onError(friendlyError(`HTTP ${res.statusCode}: ${raw}`, res.statusCode))
        })
        return
      }

      log.info('[Ollama] Streaming started')
      let buf = ''

      res.on('data', (chunk: Buffer) => {
        if (aborted) return
        buf += chunk.toString()
        const lines = buf.split('\n')
        buf = lines.pop() ?? ''

        for (const line of lines) {
          if (!line.trim()) continue
          try {
            const parsed = JSON.parse(line)
            const content: string = parsed.message?.content ?? ''
            if (content) onChunk({ content, done: false })
            if (parsed.done) onChunk({ content: '', done: true })
          } catch { /* skip malformed lines */ }
        }
      })

      res.on('end', () => {
        if (aborted) return
        if (buf.trim()) {
          try {
            const parsed = JSON.parse(buf)
            const content: string = parsed.message?.content ?? ''
            if (content) onChunk({ content, done: false })
          } catch { /* skip */ }
        }
        log.info('[Ollama] Stream done')
        onDone()
      })

      res.on('error', (err) => {
        if (aborted) return
        log.error(`[Ollama] Response error: ${err.message}`)
        onError(friendlyError(err.message))
      })
    })

    req.on('error', (err) => {
      if (aborted) return
      log.error(`[Ollama] Request error: ${err.message}`)
      onError(friendlyError(err.message))
    })

    req.on('timeout', () => {
      if (aborted) return
      req.destroy()
      log.error('[Ollama] Request timed out')
      onError('模型推理超时（超过 5 分钟），请尝试更短的提示词，或检查 Ollama 模型加载状态')
    })

    req.write(body)
    req.end()

    return () => {
      aborted = true
      req.destroy()
    }
  }

  normalizeError(raw: string, statusCode?: number): string {
    return friendlyError(raw, statusCode)
  }
}
