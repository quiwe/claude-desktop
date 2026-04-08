/**
 * Maoqiu Claude — Electron IPC 通信层
 * 所有 main ↔ renderer 通信的统一入口
 * 模式：ipcMain.handle（请求-响应）+ ipcMain.on（事件推送）
 */

import { ipcMain, webContents, BrowserWindow, dialog, shell, app } from 'electron'
import fs from 'fs'
import path from 'path'
import log from 'electron-log'
import {
  getSettings, setSettings, resetSettings,
  getSkillSettings, setSkillSettings,
} from '../settings-store.js'
import {
  listSessions, getSession, getActiveSession, setActiveSession,
  createSession, deleteSession, clearSessions,
  appendMessage, patchLastMessage, popLastMessage,
  searchSessions, saveDraft, loadDraft, clearDraft,
  saveSnapshot, getSnapshot, restoreFromSnapshot,
} from './session-store.js'
import {
  getAllTemplates, getTemplatesByCategory, getTemplateById,
  createTemplate, updateTemplate, deleteTemplate,
  getRecentTemplates, useTemplate, extractVariables, getAllCategories,
} from './prompt-library-store.js'
import { getSkillManager } from '../skills/index.js'
import { getActiveProvider } from '../providers/index.js'
import { sendMessage, cancelMessage } from '../claude-service.js'
import { checkCliPath } from '../claude-service.js'

// ─── Internal Helpers ─────────────────────────────────────────────────────

function broadcast(channel: string, data: unknown): void {
  webContents.getAllWebContents().forEach(win => win.send(channel, data))
}

function sendToRenderer(channel: string, data: unknown): void {
  BrowserWindow.getAllWindows().forEach(win => {
    if (!win.isDestroyed()) win.webContents.send(channel, data)
  })
}

// ─── IPC Register ─────────────────────────────────────────────────────────

export function registerAllIpcHandlers(): void {
  // ── Settings ───────────────────────────────────────────────────────────
  ipcMain.handle('settings:get', () => getSettings())

  ipcMain.handle('settings:set', (_, patch) => {
    const updated = setSettings(patch)
    sendToRenderer('settings:changed', updated)
    return updated
  })

  ipcMain.handle('settings:reset', () => resetSettings())

  // ── Session ────────────────────────────────────────────────────────────
  ipcMain.handle('session:list', () => listSessions())

  ipcMain.handle('session:get', (_, id: string) => getSession(id))

  ipcMain.handle('session:get-active', () => getActiveSession())

  ipcMain.handle('session:set-active', (_, id: string) => {
    setActiveSession(id)
    return true
  })

  ipcMain.handle('session:create', (_, override) => createSession(override ?? {}))

  ipcMain.handle('session:delete', (_, id: string) => deleteSession(id))

  ipcMain.handle('session:clear', () => clearSessions())

  ipcMain.handle('session:search', (_, query: string) => searchSessions(query))

  // ── Messages ───────────────────────────────────────────────────────────
  ipcMain.handle('message:append', (_, sessionId: string, message) => {
    appendMessage(sessionId, message)
    return true
  })

  ipcMain.handle('message:patch-last', (_, sessionId: string, patch) => {
    patchLastMessage(sessionId, patch)
    return true
  })

  ipcMain.handle('message:pop-last', (_, sessionId: string) => {
    popLastMessage(sessionId)
    return true
  })

  // ── Draft ─────────────────────────────────────────────────────────────
  ipcMain.handle('draft:save', (_, sessionId: string, content: string) => {
    saveDraft(sessionId, content)
    return true
  })

  ipcMain.handle('draft:load', (_, sessionId: string) => loadDraft(sessionId))

  ipcMain.handle('draft:clear', (_, sessionId: string) => {
    clearDraft(sessionId)
    return true
  })

  // ── Snapshot ───────────────────────────────────────────────────────────
  ipcMain.handle('snapshot:save', (_, sessionId: string, messages) => {
    saveSnapshot(sessionId, messages)
    return true
  })

  ipcMain.handle('snapshot:get', () => getSnapshot())

  ipcMain.handle('snapshot:restore', () => restoreFromSnapshot())

  ipcMain.handle('snapshot:clear', () => {
    clearSnapshot()
    return true
  })

  // ── Prompt Library ──────────────────────────────────────────────────────
  ipcMain.handle('prompt:list', () => getAllTemplates())

  ipcMain.handle('prompt:by-category', (_, category: string) => getTemplatesByCategory(category))

  ipcMain.handle('prompt:get', (_, id: string) => getTemplateById(id))

  ipcMain.handle('prompt:create', (_, patch) => createTemplate(patch))

  ipcMain.handle('prompt:update', (_, id: string, patch) => updateTemplate(id, patch))

  ipcMain.handle('prompt:delete', (_, id: string) => deleteTemplate(id))

  ipcMain.handle('prompt:recent', (_, limit?: number) => getRecentTemplates(limit))

  ipcMain.handle('prompt:use', (_, id: string, variables?: Record<string, string>) =>
    useTemplate(id, variables)
  )

  ipcMain.handle('prompt:extract-vars', (_, content: string) => extractVariables(content))

  ipcMain.handle('prompt:categories', () => getAllCategories())

  // ── Chat ───────────────────────────────────────────────────────────────
  ipcMain.handle('chat:send', (_, payload: {
    prompt: string
    sessionId: string
    attachments?: Array<{
      id: string; name: string; type: 'text' | 'image'
      content?: string; dataUrl?: string
    }>
  }) => {
    const { prompt, sessionId, attachments } = payload

    // 保存快照（崩溃恢复用）
    const session = getSession(sessionId)
    if (session) {
      saveSnapshot(sessionId, session.messages)
    }

    // 设置附件（供 claude-service 消费）
    if (attachments?.length) {
      const { setAttachments } = require('../claude-service.js')
      setAttachments(attachments)
    }

    // 追加用户消息
    appendMessage(sessionId, {
      id: crypto.randomUUID(),
      role: 'user',
      content: prompt,
      timestamp: Date.now(),
      attachments,
    })

    // 追加空的助手消息占位
    appendMessage(sessionId, {
      id: crypto.randomUUID(),
      role: 'assistant',
      content: '',
      timestamp: Date.now(),
    })

    sendMessage(prompt)
    return true
  })

  ipcMain.handle('chat:cancel', () => {
    cancelMessage()
    return true
  })

  ipcMain.handle('chat:check-cli', (_, cliPath: string) => checkCliPath(cliPath))

  // ── Local Provider ─────────────────────────────────────────────────────
  ipcMain.handle('provider:test', async (_, config: {
    id: string; baseUrl: string; apiKey: string; model: string; enabled: boolean
  }) => {
    const active = getActiveProvider({
      id: config.id as 'ollama' | 'lmstudio' | 'openai-compatible',
      baseUrl: config.baseUrl,
      apiKey: config.apiKey,
      model: config.model,
      enabled: config.enabled,
    })
    if (!active) return { ok: false, error: '本地模型未启用' }
    return active.provider.testConnection()
  })

  ipcMain.handle('provider:list-models', async (_, config: {
    id: string; baseUrl: string; apiKey: string; model: string; enabled: boolean
  }) => {
    const active = getActiveProvider({
      id: config.id as 'ollama' | 'lmstudio' | 'openai-compatible',
      baseUrl: config.baseUrl,
      apiKey: config.apiKey,
      model: config.model,
      enabled: config.enabled,
    })
    if (!active) return { ok: false, error: '本地模型未启用' }
    return active.provider.listModels()
  })

  // ── Skills ─────────────────────────────────────────────────────────────
  ipcMain.handle('skills:get-all', () => {
    return getSkillManager().getAllSkills().map(s => ({
      name: s.name,
      description: s.description,
      priority: s.priority,
      tags: s.tags,
      hidden: s.hidden,
      multiEnable: s.multiEnable,
    }))
  })

  ipcMain.handle('skills:reload', () => {
    getSkillManager().reload()
    return getSkillManager().getAllSkills().map(s => s.name)
  })

  ipcMain.handle('skills:explain', (_, prompt: string) => {
    return getSkillManager().explainMatch(prompt)
  })

  ipcMain.handle('skills:get-settings', () => getSkillSettings())

  ipcMain.handle('skills:set-settings', (_, settings: Record<string, boolean>) => {
    const saved = setSkillSettings(settings)
    getSkillManager().setSkillSettings(saved)
    return saved
  })

  // ── Skills: Create ─────────────────────────────────────────────────────
  ipcMain.handle('skills:save', async (_, skill: {
    name: string; description: string; instruction: string
    tags: string[]; triggers: Array<{ keyword?: string; regex?: string; field?: string }>
    priority: number; hidden: boolean
  }) => {
    const skillsDir = getSkillManager().getSkillsDir()
    const sanitized = skill.name.trim().replace(/[^a-zA-Z0-9_\-]/g, '-').toLowerCase()
    if (!sanitized) return { ok: false, error: '技能名称不能为空' }
    const finalDir = path.join(skillsDir, sanitized)
    if (fs.existsSync(finalDir)) return { ok: false, error: `技能 "${sanitized}" 已存在` }
    try {
      fs.mkdirSync(finalDir, { recursive: true })
      fs.writeFileSync(path.join(finalDir, 'config.json'), JSON.stringify({
        name: sanitized,
        description: skill.description?.trim() ?? '',
        priority: typeof skill.priority === 'number' ? skill.priority : 10,
        tags: Array.isArray(skill.tags) ? skill.tags : [],
        triggers: (skill.triggers ?? []).map(t => ({
          keyword: t.keyword,
          regex: t.regex,
          field: t.field ?? 'content',
        })),
        hidden: Boolean(skill.hidden),
      }, null, 2), 'utf-8')
      fs.writeFileSync(path.join(finalDir, 'SKILL.md'), skill.instruction?.trim() ?? '', 'utf-8')
      getSkillManager().reload()
      log.info('[IPC] skills:save — created skill:', sanitized)
      return { ok: true }
    } catch (err) {
      log.error('[IPC] skills:save failed:', err)
      try { fs.rmSync(finalDir, { recursive: true, force: true }) } catch { /* ignore */ }
      return { ok: false, error: String(err) }
    }
  })

  // ── File Operations ─────────────────────────────────────────────────────
  ipcMain.handle('file:pick', async (_, options?: { types?: string[] }) => {
    const filters = [
      { name: '图片', extensions: ['png', 'jpg', 'jpeg', 'gif', 'webp', 'bmp'] },
      { name: '文档', extensions: ['pdf', 'docx', 'pptx', 'xlsx'] },
      { name: '文本', extensions: ['txt', 'md', 'py', 'ts', 'js', 'json', 'html', 'css', 'csv'] },
      { name: '所有文件', extensions: ['*'] },
    ]
    const result = await dialog.showOpenDialog({
      properties: ['openFile', 'multiSelections'],
      filters,
    })
    if (result.canceled || result.filePaths.length === 0) return []

    return result.filePaths.map(filePath => {
      const name = path.basename(filePath)
      const ext = path.extname(filePath).toLowerCase()
      const imageExts = ['.png', '.jpg', '.jpeg', '.gif', '.webp', '.bmp']
      const isImage = imageExts.includes(ext)
      let stat: fs.Stats
      try {
        stat = fs.statSync(filePath)
      } catch {
        return null
      }
      return {
        id: crypto.randomUUID(),
        name,
        type: isImage ? 'image' : 'text',
        size: stat.size,
        path: filePath,
        mimeType: isImage ? `image/${ext.slice(1)}` : 'text/plain',
      }
    }).filter(Boolean)
  })

  // ── Window Controls ─────────────────────────────────────────────────────
  ipcMain.handle('window:minimize', () => BrowserWindow.getFocusedWindow()?.minimize())
  ipcMain.handle('window:maximize', () => {
    const win = BrowserWindow.getFocusedWindow()
    if (win?.isMaximized()) win.unmaximize()
    else win?.maximize()
  })
  ipcMain.handle('window:close', () => BrowserWindow.getFocusedWindow()?.close())
  ipcMain.handle('window:is-maximized', () => BrowserWindow.getFocusedWindow()?.isMaximized() ?? false)

  // ── App Info ───────────────────────────────────────────────────────────
  ipcMain.handle('app:info', () => ({
    version: app.getVersion(),
    name: app.getName(),
    platform: process.platform,
    arch: process.arch,
    electron: process.versions.electron,
    chrome: process.versions.chrome,
    node: process.versions.node,
  }))

  // ── External Links ───────────────────────────────────────────────────────
  ipcMain.handle('shell:open-external', (_, url: string) => {
    return shell.openExternal(url)
  })

  log.info('[IPC] 所有 IPC handlers 注册完成')
}

// ─── Event Emitters（供 claude-service 等内部模块调用）──────────────────────

export function emitDelta(content: string): void {
  sendToRenderer('assistant_delta', { content })
}

export function emitDone(exitCode: number): void {
  sendToRenderer('assistant_done', { exitCode })
  clearSnapshot()
}

export function emitError(message: string): void {
  sendToRenderer('error', { message })
}

export function emitStatus(text: string, level: string): void {
  sendToRenderer('status', { text, level })
}

export function emitLog(entry: { id: string; level: string; text: string; timestamp: number }): void {
  sendToRenderer('log', entry)
}

export function emitActiveSkills(names: string[]): void {
  sendToRenderer('skills:active', names)
}
