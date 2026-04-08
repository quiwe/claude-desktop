import http from 'http'
import { spawn, ChildProcess, execSync } from 'child_process'
import { webContents } from 'electron'
import { getSettings } from './settings-store.js'
import log from 'electron-log'
import { getActiveProvider, ChatMessage } from './providers/index.js'
import { getSkillManager } from './skills/index.js'

let currentProcess: ChildProcess | null = null

// Pending file attachments for the current message
interface FileAttachment {
  id: string
  name: string
  type: 'text' | 'image'
  content?: string
  dataUrl?: string
}
let currentAttachments: FileAttachment[] = []

export function setAttachments(files: FileAttachment[]): void {
  currentAttachments = files
}

// ─── Skill context helpers ───────────────────────────────────────────────────────

/** Send active skill names to renderer (for UI badge/panel) */
function sendActiveSkills(skillNames: string[]): void {
  const wins = webContents.getAllWebContents()
  for (const win of wins) {
    win.send('skills:active', skillNames)
  }
}

import type { ContentBlock } from './providers/types.js'

/** Format file attachments into a text block to prepend to the prompt */
function formatAttachmentsText(): string {
  if (!currentAttachments.length) return ''
  const lines: string[] = ['[附件文件]']
  for (const f of currentAttachments) {
    if (f.type === 'text' && f.content !== undefined) {
      lines.push(`--- ${f.name} ---`)
      lines.push(f.content)
      lines.push(`--- ${f.name} 结束 ---`)
    } else if (f.type === 'image' && f.dataUrl) {
      lines.push(`[图片附件: ${f.name}]`)
      lines.push(`![${f.name}](${f.dataUrl})`)
    }
  }
  lines.push('[/附件文件]\n')
  return lines.join('\n')
}

/** Build structured content blocks from attachments */
function buildContentBlocks(textPrompt: string): ContentBlock[] {
  const blocks: ContentBlock[] = []
  if (textPrompt.trim()) {
    blocks.push({ type: 'text', text: textPrompt })
  }
  for (const f of currentAttachments) {
    if (f.type === 'image' && f.dataUrl) {
      blocks.push({ type: 'image_url', image_url: { url: f.dataUrl } })
    }
  }
  return blocks
}

/** Check if a model name suggests vision capability */
function isVisionModel(modelName: string): boolean {
  const lower = modelName.toLowerCase()
  return lower.includes('vision') || lower.includes('vl') ||
    lower.includes('llava') || lower.includes('qwen2-vl') ||
    lower.includes('glm4-vision') || lower.includes('internvl') ||
    lower.includes('pixtral') || lower.includes('minimax-vl')
}

function parseEnvConfig(jsonStr: string): Record<string, string> {
  if (!jsonStr.trim()) return {}
  try {
    const parsed = JSON.parse(jsonStr)
    if (parsed.env && typeof parsed.env === 'object') return parsed.env as Record<string, string>
    return parsed as Record<string, string>
  } catch {
    log.warn('[Claude] Failed to parse env config')
    return {}
  }
}

function sendToRenderer(channel: string, data: unknown): void {
  const wins = webContents.getAllWebContents()
  for (const win of wins) {
    win.send(channel, data)
  }
}

function sendSystemCard(type: 'error' | 'warning' | 'info', message: string, detail?: string): void {
  sendToRenderer('error', { message, detail })
}

function sendLog(level: 'info' | 'warning' | 'error', text: string): void {
  sendToRenderer('log', { id: crypto.randomUUID(), level, text, timestamp: Date.now() })
}

// ─── Message sender (entry point) ────────────────────────────────────────────────

export function sendMessage(prompt: string): void {
  const settings = getSettings()
  // Save attachments before canceling (cancelMessage clears them)
  const savedAttachments = [...currentAttachments]
  log.info('[Claude] attachments saved count:', savedAttachments.length)
  cancelMessage()
  // Restore attachments so senders can use them
  currentAttachments = savedAttachments
  log.info('[Claude] attachments restored count:', currentAttachments.length, 'types:', currentAttachments.map(f => f.type).join(','))

  // Format attachments to prepend to prompt
  const attachmentsText = formatAttachmentsText()
  const fullPrompt = attachmentsText ? `${attachmentsText}${prompt}` : prompt

  // Resolve skills BEFORE building the request
  const skillManager = getSkillManager()
  const ctx = skillManager.resolveForMessage(prompt)
  const { systemPrompt } = ctx.builtPrompt
  const skillNames = ctx.activeSkills.map(s => s.name)

  log.info('[Claude] Active skills:', skillNames.join(', ') || '(none)')
  log.debug('[Claude] Skill summary:', ctx.summary)

  // Push active skills to renderer for UI
  sendActiveSkills(skillNames)

  // Sync base prompt from settings into SkillManager (in case it changed)
  skillManager.setBasePrompt(settings.systemPrompt ?? '')

  // Priority: local provider > MinMax API > CLI
  if (settings.localProvider?.enabled) {
    sendViaLocalProvider(fullPrompt, fullPrompt, systemPrompt, settings)
    return
  }

  const envConfig = parseEnvConfig(settings.envConfig)
  const baseUrl = envConfig['ANTHROPIC_BASE_URL']
  const authToken = envConfig['ANTHROPIC_AUTH_TOKEN']

  if (baseUrl && authToken) {
    sendViaMinMax(fullPrompt, systemPrompt, settings, baseUrl, authToken)
  } else {
    sendViaCli(fullPrompt, systemPrompt, settings)
  }
}

// ─── Local Provider (Ollama / LM Studio) ───────────────────────────────────────
function sendViaLocalProvider(
  prompt: string,
  fullPrompt: string,
  systemPrompt: string,
  settings: ReturnType<typeof getSettings>,
): void {
  const active = getActiveProvider(settings.localProvider!)
  if (!active) {
    sendSystemCard('error', '本地模型未配置或未启用，请在设置中启用并配置')
    sendLog('error', 'Local provider not configured or disabled')
    sendToRenderer('assistant_done', { exitCode: 1 })
    return
  }

  const { provider, config } = active
  const model = config.model?.trim()
  if (!model) {
    sendSystemCard('error', `请先选择一个 ${provider.name} 模型`, '在设置中选择模型后重试')
    sendLog('error', `No model selected for ${provider.name}`)
    sendToRenderer('assistant_done', { exitCode: 1 })
    return
  }

  // Warn if images attached but model doesn't look like a vision model
  const hasImages = currentAttachments.some(f => f.type === 'image')
  if (hasImages && !isVisionModel(model)) {
    sendSystemCard('warning', `当前模型「${model}」可能不支持图片输入`, '建议使用 vision 模型（如包含 vision/llava/glm4-vision 等关键字的模型）')
    sendLog('warning', `[${provider.name}] 图片附件已发送，但模型 "${model}" 可能不支持 vision`)
  }

  sendToRenderer('status', { text: `${provider.name} 生成中…`, level: 'info' })

  const messages: ChatMessage[] = []
  if (systemPrompt?.trim()) {
    messages.push({ role: 'system', content: systemPrompt.trim() })
  }

  // Build user message: use content blocks if images are attached, otherwise plain text
  if (hasImages) {
    messages.push({ role: 'user', content: buildContentBlocks(prompt) })
  } else {
    messages.push({ role: 'user', content: prompt })
  }

  sendLog('info', `[${provider.name}] 模型: ${model} | Base: ${config.baseUrl} | 图片: ${hasImages}`)

  let tickSeconds = 0
  const tickInterval = setInterval(() => {
    tickSeconds += 10
    sendToRenderer('status', {
      text: `${provider.name} 生成中… ${tickSeconds}s`,
      level: 'info',
    })
    sendLog('info', `[${provider.name}] 推理进行中 ${tickSeconds}s`)
  }, 10000)

  // Prevent double-triggering when fallback starts
  let done = false
  const markDone = () => { if (done) return; done = true; clearInterval(tickInterval) }

  const tryFallback = (localErrMsg: string) => {
    markDone()
    sendLog('warning', `[${provider.name}] 本地模型失败，尝试备用后端…`)

    const envConfig = parseEnvConfig(settings.envConfig)
    const baseUrl = envConfig['ANTHROPIC_BASE_URL']
    const authToken = envConfig['ANTHROPIC_AUTH_TOKEN']
    const systemPrompt = getSkillManager().resolveForMessage(prompt).builtPrompt.systemPrompt

    if (baseUrl && authToken) {
      sendSystemCard('info', `${provider.name} 未响应，已自动切换到 MinMax API`, localErrMsg)
      sendViaMinMax(fullPrompt, systemPrompt, settings, baseUrl, authToken)
    } else {
      sendSystemCard('info', `${provider.name} 未响应，已自动切换到 Claude CLI`)
      sendViaCli(fullPrompt, systemPrompt, settings)
    }
  }

  const abort = provider.streamChat(
    messages,
    model,
    (chunk) => {
      if (chunk.done) return
      sendToRenderer('assistant_delta', { content: chunk.content })
    },
    () => {
      markDone()
      sendToRenderer('assistant_done', { exitCode: 0 })
    },
    (err) => {
      const friendly = provider.normalizeError(err)
      log.warn(`[${provider.name}] stream error: ${err}`)
      const isRecoverable = err.includes('超时') || err.includes('timed out') ||
        err.includes('timeout') || err.includes('ECONNREFUSED') ||
        err.includes('connection') || err.includes('no response') ||
        err.includes('abort') || err.includes('abort')
      if (isRecoverable) {
        tryFallback(friendly)
      } else {
        markDone()
        sendSystemCard('error', friendly, err)
        sendLog('error', `[${provider.name}] ${err}`)
        sendToRenderer('assistant_done', { exitCode: 1 })
      }
    },
  )

  ;(global as Record<string, unknown>).__localAbort = abort
}

// ─── MinMax API ─────────────────────────────────────────────────────────────────
function sendViaMinMax(
  prompt: string,
  systemPrompt: string,
  settings: ReturnType<typeof getSettings>,
  baseUrl: string,
  authToken: string,
): void {
  const model = settings.model?.trim() || 'MiniMax-M2.7'

  const messages: ChatMessage[] = []
  if (systemPrompt?.trim()) {
    messages.push({ role: 'system', content: systemPrompt.trim() })
  }

  const hasImages = currentAttachments.some(f => f.type === 'image')

  if (hasImages) {
    if (!isVisionModel(model)) {
      sendSystemCard('error', `当前模型「${model}」不支持图片输入`,
        '请在设置中将模型改为 MiniMax-VL 系列（如 MiniMax-VL-01）后再上传图片')
      sendLog('error', `[MinMax] 图片附件被忽略，模型 "${model}" 不支持 vision`)
      sendToRenderer('assistant_done', { exitCode: 1 })
      return
    }
    // Use multimodal endpoint for vision models
    messages.push({ role: 'user', content: buildContentBlocks(prompt) })
  } else {
    messages.push({ role: 'user', content: prompt })
  }

  const requestBody: Record<string, unknown> = {
    model,
    tokens_to_generate: 4096,
    stream: true,
    messages,
  }
  const body = JSON.stringify(requestBody)

  // Use multimodal endpoint for vision
  const path = hasImages ? '/v1/image/chatcompletion_v2' : '/v1/text/chatcompletion_v2'
  const url = new URL(path, baseUrl)

  const options = {
    hostname: url.hostname,
    port: url.port || (url.protocol === 'https:' ? 443 : 80),
    path: url.pathname,
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${authToken}`,
      'Content-Length': Buffer.byteLength(body),
    },
  }

  log.info('[Claude] MinMax request to:', url.toString())
  log.info('[MinMax] messages count:', messages.length, 'user content type:', typeof messages[messages.length-1]?.content, Array.isArray(messages[messages.length-1]?.content) ? `(blocks: ${(messages[messages.length-1].content as unknown[]).length})` : '')
  sendToRenderer('status', { text: '发送请求…', level: 'info' })
  sendLog('info', `[MinMax] 模型: ${model} | ${baseUrl}`)

  const client = url.protocol === 'https:' ? require('https') : http
  let req: ReturnType<typeof client.request>

  const cleanup = () => { req = undefined as unknown as ReturnType<typeof client.request> }
  ;(global as Record<string, unknown>).__httpAbort = cleanup

  req = client.request(options, (res) => {
    if (res.statusCode !== 200) {
      let raw = ''
      res.on('data', (c: Buffer) => { raw += c.toString() })
      res.on('end', () => {
        const full = `HTTP ${res.statusCode}: ${raw}`
        sendSystemCard('error', 'MinMax API 请求失败', full)
        sendLog('error', `[MinMax] ${full}`)
        sendToRenderer('assistant_done', { exitCode: 1 })
        cleanup()
      })
      return
    }

    sendToRenderer('status', { text: '接收中…', level: 'info' })
    let buf = ''

    res.on('data', (chunk: Buffer) => {
      buf += chunk.toString()
      const lines = buf.split('\n')
      buf = lines.pop() ?? ''

      for (const line of lines) {
        if (!line.startsWith('data: ')) continue
        const data = line.slice(6).trim()
        if (data === '[DONE]' || !data) continue
        try {
          const parsed = JSON.parse(data)
          const content = getMinMaxContent(parsed)
          if (content) sendToRenderer('assistant_delta', { content })
        } catch { /* skip */ }
      }
    })

    res.on('end', () => {
      if (buf.trim() && buf.trim() !== '[DONE]') {
        try {
          const content = getMinMaxContent(JSON.parse(buf.replace(/^data: /, '')))
          if (content) sendToRenderer('assistant_delta', { content })
        } catch { /* skip */ }
      }
      sendToRenderer('assistant_done', { exitCode: 0 })
      cleanup()
    })
  })

  req.on('error', (err: Error) => {
    sendSystemCard('error', `MinMax 连接失败: ${err.message}`, err.message)
    sendLog('error', `[MinMax] ${err.message}`)
    sendToRenderer('assistant_done', { exitCode: 1 })
    cleanup()
  })

  req.write(body)
  req.end()
}

function getMinMaxContent(parsed: Record<string, unknown>): string {
  if (parsed.choices && Array.isArray(parsed.choices)) {
    const choice = parsed.choices[0] as Record<string, unknown>
    if (choice.delta && typeof choice.delta === 'object') {
      const delta = choice.delta as Record<string, unknown>
      if (typeof delta.content === 'string' && delta.content) return delta.content
    }
  }
  return ''
}

// ─── CLI ────────────────────────────────────────────────────────────────────────
function sendViaCli(
  prompt: string,
  systemPrompt: string,
  settings: ReturnType<typeof getSettings>,
): void {
  const customEnv = parseEnvConfig(settings.envConfig)
  const env: Record<string, string> = {}
  for (const [k, v] of Object.entries(process.env)) {
    if (v !== undefined) env[k] = v
  }
  Object.assign(env, customEnv)
  if (settings.apiKey) env.ANTHROPIC_API_KEY = settings.apiKey

  // Inject system prompt via CLAUDE_CODE_ARGS or env if supported
  // Otherwise embed in the prompt itself
  let cliPrompt = prompt
  if (systemPrompt?.trim()) {
    cliPrompt = `${systemPrompt.trim()}\n\n${prompt}`
  }

  const nodePaths = '/opt/homebrew/bin:/usr/local/bin:/usr/bin:/bin'
  env.PATH = env.PATH ? `${nodePaths}:${env.PATH}` : nodePaths

  const escaped = cliPrompt.replace(/'/g, "'\\''")
  log.info('[Claude] CLI spawn:', settings.claudeCliPath)

  currentProcess = spawn('/bin/bash', ['-c', `${settings.claudeCliPath} --print '${escaped}' < /dev/null`], {
    env,
    shell: false,
    stdio: ['pipe', 'pipe', 'pipe'],
  })

  sendToRenderer('status', { text: 'Claude 生成中…', level: 'info' })
  sendLog('info', '[CLI] claude --print')

  let hasStarted = false

  const processLine = (raw: string): void => {
    const line = raw.endsWith('\n') ? raw.slice(0, -1) : raw
    const trimmed = line.trim()

    if (!trimmed) {
      if (hasStarted) sendToRenderer('assistant_delta', { content: '\n' })
      return
    }

    const isSystem = /^(Warning|Error|error|WARNING|STDERR)/i.test(trimmed)
    if (!hasStarted) {
      if (isSystem) {
        const level = /^Error/i.test(trimmed) ? 'error' : 'warning'
        sendToRenderer('log', { id: crypto.randomUUID(), level, text: trimmed, timestamp: Date.now() })
      } else {
        hasStarted = true
        sendToRenderer('assistant_delta', { content: line + '\n' })
      }
    } else {
      sendToRenderer('assistant_delta', { content: line + '\n' })
    }
  }

  currentProcess.stdout?.on('data', (data: Buffer) => {
    const chunk = data.toString('utf-8')
    for (const line of chunk.split('\n')) processLine(line)
  })

  currentProcess.stderr?.on('data', (data: Buffer) => {
    const text = data.toString('utf-8').trim()
    if (text) sendLog('warning', `[CLI] ${text}`)
  })

  currentProcess.on('error', (err: Error) => {
    sendSystemCard('error', `CLI 错误: ${err.message}`, err.message)
    sendLog('error', `[CLI] ${err.message}`)
    sendToRenderer('assistant_done', { exitCode: 1 })
    currentProcess = null
  })

  currentProcess.on('close', (code) => {
    sendToRenderer('assistant_done', { exitCode: code ?? -1 })
    currentProcess = null
  })
}

// ─── Exports ─────────────────────────────────────────────────────────────────────
export function cancelMessage(): void {
  if (currentProcess) {
    currentProcess.kill('SIGTERM')
    currentProcess = null
  }
  const abort = (global as Record<string, unknown>).__localAbort as (() => void) | undefined
  if (abort) { abort(); delete (global as Record<string, unknown>).__localAbort }
  const cleanup = (global as Record<string, unknown>).__httpAbort as (() => void) | undefined
  if (cleanup) { cleanup(); delete (global as Record<string, unknown>).__httpAbort }
}

export function checkCliPath(cliPath: string): { found: boolean; version?: string } {
  try {
    const version = execSync(`"${cliPath}" --version 2>&1`, { timeout: 5000 }).toString().trim()
    return { found: true, version }
  } catch {
    return { found: false }
  }
}
