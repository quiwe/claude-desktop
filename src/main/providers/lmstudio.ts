import http from 'http'
import https from 'https'
import log from 'electron-log'
import { LocalProvider, LocalProviderConfig, ProviderConnectionResult, ChatMessage, StreamChunk } from './types.js'

const DEFAULT_URL = 'http://localhost:1234/v1'

function makeClient(baseUrl: string) {
  const u = new URL(baseUrl)
  return u.protocol === 'https:' ? https : http
}

function friendlyError(raw: string, statusCode?: number): string {
  const lower = raw.toLowerCase()
  if (statusCode === 0 || lower.includes('econnrefused') || lower.includes('connect')) {
    return 'LM Studio 服务未启动，请确保已在本地运行 LM Studio 并开启 Local Server'
  }
  if (lower.includes('timeout') || lower.includes('timed out')) {
    return '请求超时（模型推理较慢），请耐心等待或尝试更短的提示词'
  }
  if (lower.includes('model')) return '模型不存在，请在 LM Studio 中加载对应模型'
  if (lower.includes('abort')) return '请求已取消'
  if (lower.includes('404')) return '接口不存在，LM Studio 版本可能不支持此 API'
  return raw
}

export class LMStudioProvider implements LocalProvider {
  readonly id = 'lmstudio' as const
  readonly name = 'LM Studio'

  constructor(private config: LocalProviderConfig) {}

  private get baseUrl() {
    return this.config.baseUrl?.trim() || DEFAULT_URL
  }

  // Appends /v1 if base URL has no path segment
  private resolve(path: string): URL {
    const base = this.baseBase
    const hasPath = base.includes('/', base.indexOf('://') + 3)
    const urlStr = hasPath ? `${base}${path}` : `${base}/v1${path}`
    return new URL(urlStr)
  }

  private get baseBase(): string {
    return this.config.baseUrl?.trim() || DEFAULT_URL
  }

  private get authHeader(): Record<string, string> {
    if (this.config.apiKey?.trim()) {
      return { 'Authorization': `Bearer ${this.config.apiKey.trim()}` }
    }
    return {}
  }

  async testConnection(): Promise<ProviderConnectionResult> {
    return new Promise((resolve) => {
      const url = this.resolve('/models')
      const client = makeClient(url.toString())
      const req = client.request({
        hostname: url.hostname,
        port: url.port || (url.protocol === 'https:' ? 443 : 80),
        path: url.pathname,
        method: 'GET',
        headers: { ...this.authHeader },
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
      const url = this.resolve('/models')
      const client = makeClient(url.toString())
      const req = client.request({
        hostname: url.hostname,
        port: url.port || (url.protocol === 'https:' ? 443 : 80),
        path: url.pathname,
        method: 'GET',
        headers: { ...this.authHeader },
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
            const models: string[] = (data.data || []).map((m: { id: string }) => m.id)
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

  // Non-streaming chat (not used in streaming mode)
  async chat(messages: ChatMessage[], model: string): Promise<string> {
    const body = JSON.stringify({ model: model || 'local-model', messages, stream: false })
    const url = this.resolve('/chat/completions')
    const client = makeClient(url.toString())

    return new Promise((resolve, reject) => {
      const req = client.request({
        hostname: url.hostname,
        port: url.port || 80,
        path: url.pathname,
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(body), ...this.authHeader },
        timeout: 300000,  // 5 min for slow inference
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
            resolve(data.choices?.[0]?.message?.content ?? '')
          } catch (e) {
            reject(e)
          }
        })
      })
      req.on('error', (err) => reject(new Error(friendlyError(err.message))))
      req.on('timeout', () => { req.destroy(); reject(new Error(friendlyError('请求超时（模型推理较慢）'))) })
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
    const modelId = model || 'local-model'
    const body = JSON.stringify({ model: modelId, messages, stream: true })
    const url = this.resolve('/chat/completions')
    const client = makeClient(url.toString())

    log.info(`[LMStudio] POST ${url.toString()} model=${modelId}`)

    let aborted = false

    const req = client.request({
      hostname: url.hostname,
      port: url.port || 80,
      path: url.pathname,
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Content-Length': Buffer.byteLength(body),
        ...this.authHeader,
      },
    }, (res) => {
      if (aborted) return

      if (res.statusCode !== 200) {
        let raw = ''
        res.on('data', (c: Buffer) => { raw += c.toString() })
        res.on('end', () => {
          log.error(`[LMStudio] HTTP ${res.statusCode}: ${raw}`)
          onError(friendlyError(`HTTP ${res.statusCode}: ${raw}`, res.statusCode))
        })
        return
      }

      log.info('[LMStudio] Streaming started')
      let buf = ''

      res.on('data', (chunk: Buffer) => {
        if (aborted) return
        buf += chunk.toString()
        const lines = buf.split('\n')
        buf = lines.pop() ?? ''

        for (const line of lines) {
          if (!line.startsWith('data: ')) continue
          const data = line.slice(6).trim()
          if (data === '[DONE]' || !data) continue
          try {
            const parsed = JSON.parse(data)
            const content: string = parsed.choices?.[0]?.delta?.content ?? ''
            if (content) onChunk({ content, done: false })
          } catch { /* skip malformed */ }
        }
      })

      res.on('end', () => {
        if (aborted) return
        if (buf.trim() && buf.trim() !== '[DONE]') {
          try {
            const parsed = JSON.parse(buf.replace(/^data: /, ''))
            const content: string = parsed.choices?.[0]?.delta?.content ?? ''
            if (content) onChunk({ content, done: false })
          } catch { /* skip */ }
        }
        log.info('[LMStudio] Stream done')
        onDone()
      })

      res.on('error', (err) => {
        if (aborted) return
        log.error(`[LMStudio] Response error: ${err.message}`)
        onError(friendlyError(err.message))
      })
    })

    req.on('error', (err) => {
      if (aborted) return
      log.error(`[LMStudio] Request error: ${err.message}`)
      onError(friendlyError(err.message))
    })

    req.on('timeout', () => {
      if (aborted) return
      req.destroy()
      log.error('[LMStudio] Request timed out')
      onError('模型推理超时（超过 5 分钟），请尝试更短的提示词，或检查 LM Studio 模型加载状态')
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
