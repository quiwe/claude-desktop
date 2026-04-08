/**
 * Maoqiu Claude — Workspace Prompt 拼接模块
 * 动态拼接来自 workspace/ 目录下的 Markdown 文件，构建完整的系统提示词
 */

import path from 'path'
import fs from 'fs'
import log from 'electron-log'
import { getAppConfig, getWorkspacePath } from './index.js'

export interface SystemPromptParts {
  identity: string
  soul: string
  agents: string
  tools: string
  memory: string
  user: string
  custom: string[]
}

/**
 * 读取单个 workspace 文件（安全，无报错）
 */
function readWorkspaceFile(filename: string): string {
  try {
    const filePath = path.join(getWorkspacePath(), filename)
    if (!fs.existsSync(filePath)) return ''
    return fs.readFileSync(filePath, 'utf-8').trim()
  } catch {
    return ''
  }
}

/**
 * 加载所有 workspace 文件并返回结构化对象
 */
export function loadWorkspaceFiles(): SystemPromptParts {
  return {
    identity: readWorkspaceFile('IDENTITY.md'),
    soul: readWorkspaceFile('SOUL.md'),
    agents: readWorkspaceFile('AGENTS.md'),
    tools: readWorkspaceFile('TOOLS.md'),
    memory: readWorkspaceFile('MEMORY.md'),
    user: readWorkspaceFile('USER.md'),
    custom: [], // 保留扩展用
  }
}

/**
 * 拼接完整的系统提示词
 * 顺序：identity → soul → active agents → tools → memory → user
 */
export function buildSystemPrompt(
  activeAgentNames: string[] = [],
  extraInstructions: string = '',
): string {
  const parts = loadWorkspaceFiles()
  const lines: string[] = []

  // 1. IDENTITY
  if (parts.identity) {
    lines.push('='.repeat(60))
    lines.push('# 身份')
    lines.push('='.repeat(60))
    lines.push(parts.identity)
    lines.push('')
  }

  // 2. SOUL
  if (parts.soul) {
    lines.push('='.repeat(60))
    lines.push('# 行事风格')
    lines.push('='.repeat(60))
    lines.push(parts.soul)
    lines.push('')
  }

  // 3. AGENTS
  if (parts.agents) {
    lines.push('='.repeat(60))
    lines.push('# 智能体')
    lines.push('='.repeat(60))
    lines.push(parts.agents)
    lines.push('')
  }

  // 4. 当前激活的 Agent（如果有多个，追加其专属指令）
  if (activeAgentNames.length > 0) {
    lines.push('='.repeat(60))
    lines.push(`# 当前激活的智能体: ${activeAgentNames.join(', ')}`)
    lines.push('='.repeat(60))
    for (const name of activeAgentNames) {
      const agentInstructions = readAgentInstructions(name)
      if (agentInstructions) {
        lines.push(`\n## ${name} 专属指令`)
        lines.push(agentInstructions)
      }
    }
    lines.push('')
  }

  // 5. TOOLS
  if (parts.tools) {
    lines.push('='.repeat(60))
    lines.push('# 可用工具')
    lines.push('='.repeat(60))
    lines.push(parts.tools)
    lines.push('')
  }

  // 6. MEMORY
  if (parts.memory) {
    lines.push('='.repeat(60))
    lines.push('# 持久记忆')
    lines.push('='.repeat(60))
    lines.push(parts.memory)
    lines.push('')
  }

  // 7. USER
  if (parts.user) {
    lines.push('='.repeat(60))
    lines.push('# 用户信息')
    lines.push('='.repeat(60))
    lines.push(parts.user)
    lines.push('')
  }

  // 8. 额外指令
  if (extraInstructions) {
    lines.push('='.repeat(60))
    lines.push('# 额外指令')
    lines.push('='.repeat(60))
    lines.push(extraInstructions)
    lines.push('')
  }

  return lines.join('\n')
}

/**
 * 读取指定 agent 的专属指令文件
 */
function readAgentInstructions(agentName: string): string {
  try {
    const skillsPath = getAppConfig().paths.skills
    const skillDir = path.join(skillsPath, agentName)
    const filePath = path.join(skillDir, 'INSTRUCTIONS.md')
    if (!fs.existsSync(filePath)) return ''
    return fs.readFileSync(filePath, 'utf-8').trim()
  } catch {
    return ''
  }
}

/**
 * 拼接简洁版系统提示（用于轻量场景，不含完整 tools/agents）
 */
export function buildSimpleSystemPrompt(userContext: string = ''): string {
  const parts = loadWorkspaceFiles()
  const sections: string[] = []

  if (parts.identity) sections.push(`# 身份\n${parts.identity}`)
  if (parts.soul) sections.push(`# 行事风格\n${parts.soul}`)
  if (parts.memory) sections.push(`# 记忆\n${parts.memory}`)
  if (userContext) sections.push(`# 当前上下文\n${userContext}`)
  if (parts.user) sections.push(`# 用户信息\n${parts.user}`)

  return sections.join('\n\n')
}

/**
 * 追加内容到 MEMORY.md
 */
export function appendToMemory(content: string): boolean {
  try {
    const memoryPath = path.join(getWorkspacePath(), 'MEMORY.md')
    const existing = fs.existsSync(memoryPath) ? fs.readFileSync(memoryPath, 'utf-8') : ''

    // 检查容量（最大 50KB）
    const MAX_SIZE = 50 * 1024
    if (Buffer.byteLength(existing, 'utf-8') + Buffer.byteLength(content, 'utf-8') > MAX_SIZE) {
      log.warn('[Workspace] MEMORY.md 超出容量限制，跳过追加')
      return false
    }

    const updated = existing + '\n' + content
    fs.writeFileSync(memoryPath, updated, 'utf-8')
    log.info('[Workspace] MEMORY.md 更新成功')
    return true
  } catch (err) {
    log.error('[Workspace] MEMORY.md 更新失败:', err)
    return false
  }
}

/**
 * 初始化 workspace 目录（检查缺失文件并创建默认模板）
 */
export function initWorkspace(): { created: string[]; errors: string[] } {
  const workspacePath = getWorkspacePath()
  const created: string[] = []
  const errors: string[] = []

  const defaults: Record<string, string> = {
    IDENTITY: '# IDENTITY - 身份定义\n\n## 产品名称\n**Maoqiu Claude** — 轻量、专注、高效的桌面 AI 助手\n',
    SOUL: '# SOUL - 灵魂与行事风格\n\n## 我的思维方式\n### 深度优先，而非广度优先\n',
    MEMORY: '# MEMORY - 持久记忆\n\n## 使用说明\n此文件用于在会话之间保持重要的上下文信息。\n',
  }

  if (!fs.existsSync(workspacePath)) {
    fs.mkdirSync(workspacePath, { recursive: true })
  }

  for (const [name, content] of Object.entries(defaults)) {
    const filePath = path.join(workspacePath, `${name}.md`)
    if (!fs.existsSync(filePath)) {
      try {
        fs.writeFileSync(filePath, content, 'utf-8')
        created.push(`${name}.md`)
      } catch (err) {
        errors.push(`${name}.md: ${err}`)
      }
    }
  }

  if (created.length > 0) {
    log.info('[Workspace] 创建了缺失的文件:', created.join(', '))
  }

  return { created, errors }
}
