/**
 * Maoqiu Claude — Unified Stream Requester
 *
 * Abstracts SSE/chunked parsing for all provider protocols:
 * - Ollama: NDJSON lines from /api/chat
 * - LMStudio / OpenAI-compatible: SSE from /v1/chat/completions
 * - Anthropic SSE: server-sent events from /v1/messages
 * - MinMax SSE: custom format from /v1/text/chatcompletion_v2
 *
 * Each format is a separate parseSseLine() implementation.
 * The main `streamRequest()` function orchestrates the HTTP lifecycle.
 */

import http from 'http'
import https from 'https'
import log from 'electron-log'
import type { StreamChunk } from './types.js'

export interface StreamRequestOptions {
  /** Full URL including path */
  url: string
  method?: 'GET' | 'POST'
  headers?: Record<string, string>
  /** POST body — will be JSON-stringified if object, sent as-is if string/Buffer */
  body?: unknown
  /** SSE format: 'ollama' | 'openai' | 'anthropic' | 'minmax' */
  format: 'ollama' | 'openai' | 'anthropic' | 'minmax'
  /** Called for each text delta */
  onChunk: (chunk: StreamChunk) => void
  /** Called when stream completes successfully */
  onDone: () => void
  /** Called on any error */
  onError: (message: string) => void
  /** Abort signal — setting this cancels the request */
  signal?: { aborted: boolean }
  /** Request timeout in ms (default 120000) */
  timeout?: number
}

function makeClient(url: string) {
  return new URL(url).protocol === 'https:' ? https : http
}

function normalizeBody(body: unknown): string {
  if (Buffer.isBuffer(body)) return body.toString('utf-8')
  if (typeof body === 'string') return body
  if (body === undefined || body === null) return ''
  return JSON.stringify(body)
}

// ─── Format-specific line parsers ──────────────────────────────────────────

/**
 * Ollama: each line is a raw JSON object (NDJSON).
 * { "model": "...", "message": { "content": "..." }, "done": false }
 * Final line has done=true, may contain final content again.
 */
function parseOllamaLine(raw: string): { content: string; done: boolean } | null {
  try {
    const obj = JSON.parse(raw)
    const content: string = obj.message?.content ?? ''
    const done: boolean = Boolean(obj.done)
    return { content, done }
  } catch {
    return null
  }
}

/**
 * OpenAI / LMStudio / generic compatible:
 * Each event is:
 *   event: chat.stream delta
 *   data: {"id":"...","choices":[{"delta":{"content":"..."}}]}
 *   [blank line]
 *
 * Final line: data: [DONE]
 */
function parseOpenAiLine(line: string): { content: string; done: boolean } | null {
  const dataMatch = line.match(/^data:\s*(.+)$/)
  if (!dataMatch) return null
  const data = dataMatch[1].trim()
  if (data === '[DONE]') return { content: '', done: true }
  try {
    const obj = JSON.parse(data)
    const content: string = obj.choices?.[0]?.delta?.content ?? ''
    return { content, done: false }
  } catch {
    return null
  }
}

/**
 * Anthropic SSE:
 * Each event: "event: message_delta\ndata: {...}\n\n"
 * The data block: { "type": "message_delta", "delta": { "text": "..." }, "message": { "content": "" } }
 */
function parseAnthropicLine(line: string): { content: string; done: boolean } | null {
  const dataMatch = line.match(/^data:\s*(.+)$/)
  if (!dataMatch) return null
  const data = dataMatch[1].trim()
  try {
    const obj = JSON.parse(data)
    if (obj.type === 'message_delta') {
      const content: string = obj.delta?.text ?? ''
      return { content, done: true }
    }
    if (obj.type === 'content_block_delta') {
      const content: string = obj.delta?.text ?? ''
      return { content, done: false }
    }
    return null
  } catch {
    return null
  }
}

/**
 * MinMax SSE: similar to OpenAI but field path differs.
 * {"id":"1","choices":[{"delta":{"content":"..."}}]}
 */
function parseMinMaxLine(line: string): { content: string; done: boolean } | null {
  try {
    const obj = JSON.parse(line)
    const content: string = obj.choices?.[0]?.delta?.content ?? ''
    const done = obj.choices?.[0]?.finish_reason != null
    return { content, done }
  } catch {
    return null
  }
}

type LineParser = (line: string) => { content: string; done: boolean } | null

function getLineParser(format: StreamRequestOptions['format']): LineParser {
  switch (format) {
    case 'ollama': return parseOllamaLine
    case 'openai': return parseOpenAiLine
    case 'anthropic': return parseAnthropicLine
    case 'minmax': return parseMinMaxLine
  }
}

// ─── Main stream request ───────────────────────────────────────────────────

/**
 * Execute a streaming HTTP request, parse chunks according to the format,
 * and drive the onChunk/onDone/onError callbacks.
 *
 * Returns an abort function — call it to cancel the request immediately.
 *
 * @example
 * const abort = streamRequest({
 *   url: 'http://localhost:11434/api/chat',
 *   method: 'POST',
 *   headers: { 'Content-Type': 'application/json' },
 *   body: { model: 'llama3.2', messages: [], stream: true },
 *   format: 'ollama',
 *   onChunk: (c) => process.stdout.write(c.content),
 *   onDone: () => console.log('\n[done]'),
 *   onError: (e) => console.error('[error]', e),
 * })
 * // later: abort()
 */
export function streamRequest(options: StreamRequestOptions): () => void {
  const {
    url,
    method = 'POST',
    headers = {},
    body,
    format,
    onChunk,
    onDone,
    onError,
    signal,
    timeout = 120_000,
  } = options

  let aborted = false

  const parsedUrl = new URL(url)
  const client = makeClient(url)

  const bodyData = normalizeBody(body)
  const headersWithContent: Record<string, string> = {
    'Content-Type': 'application/json',
    'Accept': 'text/event-stream',
    ...headers,
  }
  headersWithContent['Content-Length'] = String(Buffer.byteLength(bodyData))

  log.info(`[StreamRequest] ${method} ${url} format=${format}`)

  const req = client.request({
    hostname: parsedUrl.hostname,
    port: parsedUrl.port || (parsedUrl.protocol === 'https:' ? 443 : 80),
    path: parsedUrl.pathname + parsedUrl.search,
    method,
    headers: headersWithContent,
    timeout,
  }, (res) => {
    if (aborted) return

    if (res.statusCode !== 200 && res.statusCode !== 201) {
      let raw = ''
      res.on('data', (c: Buffer) => { raw += c.toString() })
      res.on('end', () => {
        log.error(`[StreamRequest] HTTP ${res.statusCode}: ${raw}`)
        onError(`HTTP ${res.statusCode}: ${raw}`)
      })
      return
    }

    const parseLine = getLineParser(format)
    let buf = ''
    let doneFired = false

    res.on('data', (chunk: Buffer) => {
      if (aborted || doneFired) return
      buf += chunk.toString()

      // Split on newlines, keep the last incomplete line in the buffer
      const lines = buf.split(/\r?\n/)
      buf = lines.pop() ?? ''

      for (const line of lines) {
        if (!line.trim()) continue // skip blank lines (SSE blank-line separator)
        if (signal?.aborted) { aborted = true; return }

        const parsed = parseLine(line)
        if (!parsed) continue

        onChunk({ content: parsed.content, done: false })
        if (parsed.done && !doneFired) {
          doneFired = true
          // Flush any remaining buffered content before signaling done
          if (buf.trim()) {
            const tail = parseLine(buf.trim())
            if (tail && tail.content) onChunk({ content: tail.content, done: false })
          }
          onChunk({ content: '', done: true })
          buf = ''
          return
        }
      }
    })

    res.on('end', () => {
      if (aborted) return
      if (doneFired) {
        // done already signaled — only log
        log.info('[StreamRequest] Stream ended')
        return
      }
      // No done:true received — flush buffer and signal done
      if (buf.trim()) {
        const parsed = parseLine(buf)
        if (parsed && parsed.content) onChunk({ content: parsed.content, done: false })
      }
      log.info('[StreamRequest] Stream ended (no explicit done)')
      onDone()
    })

    res.on('error', (err) => {
      if (aborted) return
      log.error(`[StreamRequest] Response error: ${err.message}`)
      onError(err.message)
    })
  })

  req.on('error', (err) => {
    if (aborted) return
    log.error(`[StreamRequest] Request error: ${err.message}`)
    onError(err.message)
  })

  req.on('timeout', () => {
    if (aborted) return
    req.destroy()
    log.error('[StreamRequest] Request timed out')
    onError(`请求超时（${timeout / 1000}s），请检查网络或服务状态`)
  })

  if (Buffer.isBuffer(bodyData)) {
    req.write(bodyData)
  } else if (bodyData) {
    req.write(bodyData)
  }
  req.end()

  return () => {
    aborted = true
    req.destroy()
    log.info('[StreamRequest] Aborted')
  }
}

// ─── Abortable wrapper ─────────────────────────────────────────────────────

export interface AbortableStream {
  abort: () => void
}

/**
 * Creates an abort controller that integrates with the streamRequest function.
 */
export function createAbortableStream(options: StreamRequestOptions): AbortableStream {
  const signal = { aborted: false }
  const originalOptions = { ...options, signal }
  const abort = streamRequest(originalOptions)
  return {
    abort: () => {
      signal.aborted = true
      abort()
    },
  }
}

// ─── Helper: build common headers ───────────────────────────────────────────

export function authHeaders(token: string, scheme = 'Bearer'): Record<string, string> {
  return token ? { Authorization: `${scheme} ${token}` } : {}
}

export function anthropicHeaders(apiKey: string): Record<string, string> {
  return {
    'x-api-key': apiKey,
    'anthropic-version': '2023-06-01',
    'content-type': 'application/json',
  }
}
