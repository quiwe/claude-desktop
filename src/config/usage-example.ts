/**
 * Maoqiu Claude — 配置模块使用示例
 * 展示如何根据 provider + model 发起一次聊天请求
 */

import { initConfig, getAppConfig, getProviders, getProviderById, getModels, getModelById } from './index.js'
import { getBestAvailableProvider, buildRequestUrl, buildRequestHeaders, getStreamEndpoint, getApiFormat } from './provider-selector.js'
import { selectModelForProvider, isVisionModel, getModelProvider } from './model-selector.js'
import { buildSystemPrompt } from './workspace.js'
import { getApiKey } from './auth.js'
import http from 'http'
import https from 'https'

// ─── 示例：完整请求流程 ───────────────────────────────────────────────────────

/**
 * 发起一次聊天请求的完整流程
 */
async function chatRequest(
  prompt: string,
  options: {
    modelId?: string
    providerId?: string
    systemPrompt?: string
    images?: string[] // base64 data URLs
  } = {},
): Promise<string> {
  // 1. 初始化配置
  initConfig()

  // 2. 确定使用哪个 provider
  let providerId = options.providerId
  if (!providerId) {
    const best = getBestAvailableProvider()
    providerId = best?.config.id ?? 'minimax'
  }

  // 3. 确定使用哪个 model
  let modelId = options.modelId
  if (!modelId) {
    const model = selectModelForProvider(providerId, { requireVision: Boolean(options.images?.length) })
    modelId = model?.config.id ?? 'MiniMax-M2.7-32K'
  }

  // 4. 构建系统提示词
  const systemPrompt = options.systemPrompt
    ?? buildSystemPrompt([], '')

  // 5. 构建消息
  const messages: Array<{ role: string; content: string }> = []
  if (systemPrompt) {
    messages.push({ role: 'system', content: systemPrompt })
  }
  messages.push({ role: 'user', content: prompt })

  // 6. 根据 provider 选择 API 格式并构建请求体
  const apiFormat = getApiFormat(providerId)
  const streamEndpoint = getStreamEndpoint(providerId, modelId)
  const requestUrl = buildRequestUrl(providerId, streamEndpoint)
  const headers = buildRequestHeaders(providerId)

  let body: string

  if (apiFormat === 'anthropic') {
    // Anthropic 格式（流式需要用 /v1/messages）
    const requestBody: Record<string, unknown> = {
      model: modelId,
      messages,
      stream: true,
      max_tokens: 4096,
    }
    body = JSON.stringify(requestBody)
  } else if (apiFormat === 'ollama') {
    // Ollama 格式
    const requestBody: Record<string, unknown> = {
      model: modelId,
      messages,
      stream: true,
    }
    body = JSON.stringify(requestBody)
  } else {
    // OpenAI 兼容格式（默认）
    const hasImages = (options.images?.length ?? 0) > 0

    if (hasImages && isVisionModel(modelId)) {
      // 图片消息格式
      const contentBlocks = [
        { type: 'text', text: prompt },
        ...(options.images ?? []).map(dataUrl => ({
          type: 'image_url',
          image_url: { url: dataUrl },
        })),
      ]
      messages[messages.length - 1] = { role: 'user', content: contentBlocks as unknown as string }
    }

    const requestBody: Record<string, unknown> = {
      model: modelId,
      messages,
      stream: true,
    }
    body = JSON.stringify(requestBody)
  }

  // 7. 发送请求
  return new Promise((resolve, reject) => {
    const url = new URL(requestUrl)
    const client = url.protocol === 'https:' ? https : http

    const req = client.request({
      hostname: url.hostname,
      port: url.port || (url.protocol === 'https:' ? 443 : 80),
      path: url.pathname,
      method: 'POST',
      headers: {
        ...headers,
        'Content-Length': Buffer.byteLength(body),
      },
      timeout: 60000,
    }, (res) => {
      let buf = ''
      res.on('data', (chunk: Buffer) => { buf += chunk.toString() })

      res.on('end', () => {
        if (res.statusCode !== 200) {
          reject(new Error(`HTTP ${res.statusCode}: ${buf}`))
          return
        }

        // 简单解析 SSE 流（实际项目中应更严谨处理）
        const lines = buf.split('\n')
        let fullContent = ''
        for (const line of lines) {
          if (!line.startsWith('data: ')) continue
          const data = line.slice(6).trim()
          if (data === '[DONE]') break
          try {
            const parsed = JSON.parse(data)
            const content = extractContent(parsed, apiFormat)
            if (content) fullContent += content
          } catch { /* skip */ }
        }
        resolve(fullContent)
      })
    })

    req.on('error', reject)
    req.on('timeout', () => { req.destroy(); reject(new Error('请求超时')) })
    req.write(body)
    req.end()
  })
}

// ─── 辅助函数 ───────────────────────────────────────────────────────────────

function extractContent(parsed: Record<string, unknown>, format: string): string {
  if (format === 'anthropic') {
    if (parsed.type === 'content_block_delta') {
      return (parsed.delta as Record<string, unknown>)?.text as string ?? ''
    }
  }
  // OpenAI 兼容格式
  const choices = parsed.choices as Array<Record<string, unknown>> | undefined
  if (choices?.[0]) {
    const delta = choices[0].delta as Record<string, unknown> | undefined
    return delta?.content as string ?? ''
  }
  return ''
}

// ─── 使用示例 ───────────────────────────────────────────────────────────────

/*
// 初始化（应用启动时调用一次）
initConfig()

// 例1：自动选择最优 provider + model
const response1 = await chatRequest('你好，请介绍一下你自己')

// 例2：指定使用 MiniMax
const response2 = await chatRequest(
  '解释一下什么是 React Hooks',
  { providerId: 'minimax', modelId: 'MiniMax-M2.7-32K' }
)

// 例3：带图片的请求
const response3 = await chatRequest(
  '这张图片里有什么？',
  { images: ['data:image/png;base64,ABCD...'] }
)

// 例4：自定义系统提示词
const customPrompt = buildSystemPrompt(['coding'], '你是一个代码审查助手')
const response4 = await chatRequest(
  '审查一下这段代码有什么问题',
  { systemPrompt: customPrompt }
)

// 例5：获取当前配置状态
const appConfig = getAppConfig()
const providers = getProviders()
const models = getModels()
const best = getBestAvailableProvider()

console.log('当前最优 provider:', best?.config.name)
console.log('所有可用模型:', models.map(m => m.name))
*/

// ─── Electron 初始化入口 ─────────────────────────────────────────────────────

/**
 * 在 Electron main 进程中初始化配置
 * 应在 app.whenReady() 之后调用
 */
export function setupConfigInMain(): void {
  initConfig()

  // 检查 workspace 完整性
  const { checkWorkspaceIntegrity } = require('./workspace.js')
  const { checkWorkspaceIntegrity: checkWs } = require('./workspace.js')
  const integrity = checkWs()
  if (!integrity.complete) {
    console.warn('[Config] workspace 文件夹不完整，缺失:', integrity.missing.join(', '))
  }
}

export { initConfig, chatRequest }
