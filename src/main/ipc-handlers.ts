import { ipcMain, webContents, BrowserWindow, dialog } from 'electron'
import http from 'http'
import https from 'https'
import fs from 'fs'
import path from 'path'
import log from 'electron-log'
import pdfParse from 'pdf-parse'
import mammoth from 'mammoth'
import XLSX from 'xlsx'
import JSZip from 'jszip'
import { sendMessage, cancelMessage, checkCliPath, setAttachments } from './claude-service.js'
import { getSettings, setSettings, resetSettings, getSkillSettings, setSkillSettings } from './settings-store.js'
import { getSkillManager } from './skills/index.js'
import { getConversations, saveConversations } from './conversation-store.js'
import { getActiveProvider } from './providers/index.js'
import {
  listSessions, getSession, getActiveSession, setActiveSession,
  createSession, deleteSession, clearSessions,
  appendMessage, patchLastMessage, popLastMessage,
  searchSessions, saveDraft, loadDraft, clearDraft,
  saveSnapshot, getSnapshot, clearSnapshot, restoreFromSnapshot,
} from './stores/session-store.js'
import {
  getAllTemplates, getTemplatesByCategory, getTemplateById,
  createTemplate, updateTemplate, deleteTemplate,
  getRecentTemplates, useTemplate, extractVariables, getAllCategories,
} from './stores/prompt-library-store.js'

function parseEnvConfig(jsonStr: string): Record<string, string> {
  if (!jsonStr.trim()) return {}
  try {
    const parsed = JSON.parse(jsonStr)
    if (parsed.env && typeof parsed.env === 'object') return parsed.env as Record<string, string>
    return parsed as Record<string, string>
  } catch { return {} }
}

/** Parse a GitHub URL or shorthand into owner/repo/branch/path */
function parseGithubUrl(input: string): { owner: string; repo: string; branch: string; path: string } | null {
  const trimmed = input.trim()
  // Patterns:
  // github.com/owner/repo
  // github.com/owner/repo/tree/branch
  // github.com/owner/repo/tree/branch/path
  // owner/repo
  // owner/repo/tree/branch/path
  // https://github.com/owner/repo
  const patterns = [
    /(?:https?:\/\/)?(?:www\.)?github\.com\/([^/]+)\/([^/]+?)(?:\/tree\/([^/]+))?(?:\/(.+))?/,
    /^([^/]+)\/([^/]+?)(?:\/(.+))?$/,
  ]
  for (const regex of patterns) {
    const m = trimmed.match(regex)
    if (m) {
      const owner = m[1]
      const repo = m[2]?.replace(/\.git$/, '') ?? ''
      const branchOrPath = m[3]
      if (!owner || !repo) continue
      // Determine if it's a branch or a path
      if (!branchOrPath) {
        return { owner, repo, branch: 'main', path: '' }
      }
      const knownBranches = ['main', 'master', 'develop', 'dev', 'main', 'HEAD']
      if (knownBranches.includes(branchOrPath)) {
        return { owner, repo, branch: branchOrPath, path: m[4] ?? '' }
      }
      // It's a path, default branch is main
      return { owner, repo, branch: 'main', path: branchOrPath }
    }
  }
  return null
}

export function registerIpcHandlers(): void {
  ipcMain.handle('claude:send', (_, { prompt, attachments }: { prompt: string; attachments?: Array<{ id: string; name: string; type: 'text' | 'image'; content?: string; dataUrl?: string }> }) => {
    log.info('[IPC] claude:send received, attachments:', attachments?.length ?? 0, '|', attachments?.map(a => `${a.name}(${a.type},hasDataUrl=${!!a.dataUrl})`).join(', ') ?? 'none')
    if (attachments && attachments.length > 0) {
      setAttachments(attachments)
    }
    sendMessage(prompt)
  })

  ipcMain.handle('claude:cancel', () => {
    cancelMessage()
  })

  ipcMain.handle('claude:check-path', async (_, path: string) => {
    return checkCliPath(path)
  })

  // ── Local provider: test connection ─────────────────────────────────────────
  ipcMain.handle('local:test', async (_, config: { id: string; baseUrl: string; apiKey: string; model: string; enabled: boolean }) => {
    const active = getActiveProvider({
      id: config.id as 'ollama' | 'lmstudio' | 'openai-compatible',
      baseUrl: config.baseUrl,
      apiKey: config.apiKey,
      model: config.model,
      enabled: config.enabled,
    })
    if (!active) {
      return { ok: false, error: '未配置本地模型，请先启用并填写必要信息' }
    }
    return active.provider.testConnection()
  })

  // ── Local provider: list models ──────────────────────────────────────────────
  ipcMain.handle('local:list-models', async (_, config: { id: string; baseUrl: string; apiKey: string; model: string; enabled: boolean }) => {
    const active = getActiveProvider({
      id: config.id as 'ollama' | 'lmstudio' | 'openai-compatible',
      baseUrl: config.baseUrl,
      apiKey: config.apiKey,
      model: config.model,
      enabled: config.enabled,
    })
    if (!active) {
      return { ok: false, error: '未配置本地模型' }
    }
    return active.provider.listModels()
  })

  // ── MinMax: list models ──────────────────────────────────────────────────────
  ipcMain.handle('models:list', async (_, envConfig: string) => {
    const env = parseEnvConfig(envConfig)
    const baseUrl = env['ANTHROPIC_BASE_URL']
    const token = env['ANTHROPIC_AUTH_TOKEN']

    if (!baseUrl || !token) {
      return { error: '请先填入 ANTHROPIC_BASE_URL 和 ANTHROPIC_AUTH_TOKEN' }
    }

    try {
      const url = new URL('/v1/models', baseUrl)
      const client = url.protocol === 'https:' ? https : http

      return new Promise((resolve) => {
        const req = client.request({
          hostname: url.hostname,
          port: url.port || (url.protocol === 'https:' ? 443 : 80),
          path: url.pathname,
          method: 'GET',
          headers: { 'Authorization': `Bearer ${token}` },
          timeout: 10000,
        }, (res) => {
          let body = ''
          res.on('data', (c: Buffer) => { body += c.toString() })
          res.on('end', () => {
            if (res.statusCode !== 200) {
              resolve({ error: `HTTP ${res.statusCode}: ${body}` })
              return
            }
            try {
              const data = JSON.parse(body)
              const models = (data.data || []).map((m: { id: string }) => m.id)
              resolve({ models })
            } catch {
              resolve({ error: '响应格式解析失败' })
            }
          })
        })

        req.on('error', (err: Error) => resolve({ error: err.message }))
        req.on('timeout', () => { req.destroy(); resolve({ error: '请求超时' }) })
        req.end()
      })
    } catch (err) {
      return { error: String(err) }
    }
  })

  ipcMain.handle('settings:get-all', () => {
    return getSettings()
  })

  ipcMain.handle('settings:set', (_, patch) => {
    const updated = setSettings(patch)
    webContents.getAllWebContents().forEach((win) =>
      win.send('settings:changed', updated),
    )
    return updated
  })

  ipcMain.handle('settings:reset', () => {
    return resetSettings()
  })

  ipcMain.handle('conversations:get', () => {
    return getConversations()
  })

  ipcMain.handle('conversations:save', (_, conversations) => {
    saveConversations(conversations)
  })

  ipcMain.handle('conversation:export', async (_, sessionId: string) => {
    const conversations = getConversations()
    const conv = conversations.find((c: any) => c.id === sessionId)
    if (!conv) return { ok: false, error: '会话不存在' }

    const safeName = conv.title.replace(/[^a-zA-Z0-9\u4e00-\u9fa5]/g, '-').slice(0, 50) || 'conversation'
    const timestamp = Date.now()

    const md = [
      `# ${conv.title}\n`,
      `> 导出时间：${new Date(timestamp).toLocaleString('zh-CN')}\n`,
      ...conv.messages.map((msg: any) => {
        const role = msg.role === 'user' ? '**用户**' : '**助手**'
        const time = new Date(msg.timestamp).toLocaleString('zh-CN')
        return `\n---\n\n${role} · ${time}\n\n${msg.content || '(无内容)'}\n`
      }),
    ].join('')

    const result = await dialog.showSaveDialog({
      title: '导出会话',
      defaultPath: `${safeName}-${timestamp}.zip`,
      filters: [{ name: 'ZIP Archive', extensions: ['zip'] }],
    })
    if (result.canceled || !result.filePath) return { ok: false, error: 'canceled' }

    try {
      const zip = new JSZip()
      zip.file(`${safeName}.json`, JSON.stringify(conv, null, 2))
      zip.file(`${safeName}.md`, md)
      const buf = await zip.generateAsync({ type: 'nodebuffer' })
      fs.writeFileSync(result.filePath, buf)
      log.info(`[IPC] conversation:export — saved to ${result.filePath}`)
      return { ok: true, path: result.filePath }
    } catch (err) {
      log.error('[IPC] conversation:export failed:', err)
      return { ok: false, error: String(err) }
    }
  })

  // ── Session（增强版会话）─────────────────────────────────────────────────────
  ipcMain.handle('session:list', () => listSessions())
  ipcMain.handle('session:get', (_, id: string) => getSession(id))
  ipcMain.handle('session:get-active', () => getActiveSession())
  ipcMain.handle('session:set-active', (_, id: string) => { setActiveSession(id); return true })
  ipcMain.handle('session:create', (_, override) => createSession(override ?? {}))
  ipcMain.handle('session:delete', (_, id: string) => deleteSession(id))
  ipcMain.handle('session:clear', () => clearSessions())
  ipcMain.handle('session:search', (_, query: string) => searchSessions(query))

  // ── Message ──────────────────────────────────────────────────────────────────
  ipcMain.handle('message:append', (_, sessionId: string, message) => {
    appendMessage(sessionId, message); return true
  })
  ipcMain.handle('message:patch-last', (_, sessionId: string, patch) => {
    patchLastMessage(sessionId, patch); return true
  })
  ipcMain.handle('message:pop-last', (_, sessionId: string) => {
    popLastMessage(sessionId); return true
  })

  // ── Draft ────────────────────────────────────────────────────────────────────
  ipcMain.handle('draft:save', (_, sessionId: string, content: string) => {
    saveDraft(sessionId, content); return true
  })
  ipcMain.handle('draft:load', (_, sessionId: string) => loadDraft(sessionId))
  ipcMain.handle('draft:clear', (_, sessionId: string) => { clearDraft(sessionId); return true })

  // ── Snapshot ────────────────────────────────────────────────────────────────
  ipcMain.handle('snapshot:save', (_, sessionId: string, messages) => {
    saveSnapshot(sessionId, messages); return true
  })
  ipcMain.handle('snapshot:get', () => getSnapshot())
  ipcMain.handle('snapshot:restore', () => restoreFromSnapshot())
  ipcMain.handle('snapshot:clear', () => { clearSnapshot(); return true })

  // ── Prompt Library ───────────────────────────────────────────────────────────
  ipcMain.handle('prompt:list', () => getAllTemplates())
  ipcMain.handle('prompt:by-category', (_, category: string) => getTemplatesByCategory(category))
  ipcMain.handle('prompt:get', (_, id: string) => getTemplateById(id))
  ipcMain.handle('prompt:create', (_, patch) => createTemplate(patch))
  ipcMain.handle('prompt:update', (_, id: string, patch) => updateTemplate(id, patch))
  ipcMain.handle('prompt:delete', (_, id: string) => deleteTemplate(id))
  ipcMain.handle('prompt:recent', (_, limit?: number) => getRecentTemplates(limit))
  ipcMain.handle('prompt:use', (_, id: string, variables?: Record<string, string>) =>
    useTemplate(id, variables))
  ipcMain.handle('prompt:extract-vars', (_, content: string) => extractVariables(content))
  ipcMain.handle('prompt:categories', () => getAllCategories())

  ipcMain.handle('log:get-file-path', () => {
    return log.transports.file.getFile()?.path ?? ''
  })

  // ── Skills ───────────────────────────────────────────────────────────────────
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

  ipcMain.handle('skills:get-settings', () => {
    return getSkillSettings()
  })

  ipcMain.handle('skills:set-settings', (_, settings: Record<string, boolean>) => {
    const saved = setSkillSettings(settings)
    getSkillManager().setSkillSettings(saved)
    return saved
  })

  // ── GitHub Skill Importer ──────────────────────────────────────────────
  ipcMain.handle('skills:import-from-github', async (_, url: string) => {
    const parsed = parseGithubUrl(url)
    if (!parsed) {
      return { ok: false, error: '无法解析 GitHub URL，请检查格式是否正确' }
    }
    const { owner, repo, branch, path } = parsed
    try {
      // Fetch the git tree to discover skill directories
      const treeRes = await fetch(`https://api.github.com/repos/${owner}/${repo}/git/trees/${branch}?recursive=1`, {
        headers: { 'Accept': 'application/vnd.github.v3+json', 'User-Agent': 'MaoqiuClaude/1.0' },
      })
      if (!treeRes.ok) {
        const msg = treeRes.status === 404 ? '仓库不存在或不可访问'
          : treeRes.status === 403 ? 'GitHub API 频率限制，请稍后再试'
          : `GitHub API 错误: ${treeRes.status}`
        return { ok: false, error: msg }
      }
      const treeData = await treeRes.json() as { tree: Array<{ path: string; type: string }> }
      const blobs = treeData.tree.filter(f => f.type === 'blob')

      // Find skill directories
      const skillDirs = new Set<string>()
      for (const blob of blobs) {
        const p = blob.path
        // Match: dir/config.json, dir/SKILL.md, dir.zip, dir/subskill/config.json
        if (p.endsWith('/config.json') || p.endsWith('/SKILL.md') || p.endsWith('.zip')) {
          const dir = p.includes('/') ? p.substring(0, p.lastIndexOf('/')) : p
          // Exclude nested sub-skill dirs (deeper than 2 levels from root)
          const depth = dir.split('/').length
          if (depth <= 3) skillDirs.add(dir)
        }
      }

      if (skillDirs.size === 0) {
        return { ok: false, error: '该仓库未找到任何技能（缺少 config.json、SKILL.md 或 .zip 文件）' }
      }

      // If path specified, filter to that skill
      const targetDirs = path
        ? [...skillDirs].filter(d => d === path || d.endsWith('/' + path))
        : [...skillDirs]

      if (targetDirs.length === 0) {
        return { ok: false, error: `未找到技能 "${path}"` }
      }

      const skills: Array<{ name: string; description: string; instruction: string; format: string; zipBase64?: string; rawUrl?: string; subSkills?: string[] }> = []

      for (const dir of targetDirs) {
        // Check for .zip first (most complete format)
        const zipBlob = blobs.find(f => f.path === `${dir}.zip`)
        if (zipBlob) {
          // Fetch zip content
          const rawUrl = `https://raw.githubusercontent.com/${owner}/${repo}/${branch}/${dir}.zip`
          const zipRes = await fetch(rawUrl)
          if (zipRes.ok) {
            const ab = await zipRes.arrayBuffer()
            const base64 = Buffer.from(ab).toString('base64')
            const name = dir.split('/').pop() ?? dir
            skills.push({ name, description: `导入自 ${owner}/${repo}/${dir}`, instruction: '(ZIP 格式，包含完整脚本和参考文档)', format: 'zip', zipBase64: base64, rawUrl })
          }
          continue
        }

        // Check for SKILL.md with YAML frontmatter
        const skillMdBlob = blobs.find(f => f.path === `${dir}/SKILL.md`)
        if (skillMdBlob) {
          const rawUrl = `https://raw.githubusercontent.com/${owner}/${repo}/${branch}/${dir}/SKILL.md`
          const res = await fetch(rawUrl)
          if (!res.ok) continue
          const text = await res.text()

          let name = dir.split('/').pop() ?? dir
          let description = ''
          let instruction = text

          // Parse YAML frontmatter
          const fmMatch = text.match(/^---\n([\s\S]*?)\n---/)
          if (fmMatch) {
            const fmText = fmMatch[1]
            const nameMatch = fmText.match(/^name:\s*["']?(.+?)["']?\s*$/m)
            const descMatch = fmText.match(/^description:\s*["']?(.+?)["']?\s*$/m)
            if (nameMatch) name = nameMatch[1].trim()
            if (descMatch) description = descMatch[1].trim()
            instruction = text.slice(fmMatch[0].length).trim()
          }

          skills.push({ name, description, instruction, format: 'sk-md', rawUrl })
          continue
        }

        // Check for config.json + separate files
        const configBlob = blobs.find(f => f.path === `${dir}/config.json`)
        if (configBlob) {
          const rawUrl = `https://raw.githubusercontent.com/${owner}/${repo}/${branch}/${dir}/config.json`
          const res = await fetch(rawUrl)
          if (!res.ok) continue
          try {
            const cfg = JSON.parse(await res.text())
            const name2 = cfg.name ?? (dir.split('/').pop() ?? dir)
            const description2 = cfg.description ?? ''
            let instruction2 = ''
            const instrBlob = blobs.find(f => f.path === `${dir}/instruction.md`)
            if (instrBlob) {
              const iRes = await fetch(`https://raw.githubusercontent.com/${owner}/${repo}/${branch}/${dir}/instruction.md`)
              if (iRes.ok) instruction2 = await iRes.text()
            }
            skills.push({ name: name2, description: description2, instruction: instruction2, format: 'config', rawUrl })
          } catch { /* skip malformed */ }
        }
      }

      if (skills.length === 0) {
        return { ok: false, error: '技能内容解析失败，请确认 URL 指向正确的技能目录' }
      }

      return { ok: true, skills, owner, repo }
    } catch (err) {
      log.error('[skills:import-from-github]', err)
      return { ok: false, error: String(err) }
    }
  })

  ipcMain.handle('skills:save', async (_, skill: {
    name: string; description: string; instruction: string
    tags: string[]
    triggers: Array<{ keyword?: string; regex?: string; field?: string }>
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
      log.info(`[IPC] skills:save — created skill "${sanitized}" in ${finalDir}`)
      return { ok: true }
    } catch (err) {
      log.error('[IPC] skills:save failed:', err)
      try { fs.rmSync(finalDir, { recursive: true, force: true }) } catch { /* ignore */ }
      return { ok: false, error: String(err) }
    }
  })

  // ── Window controls ───────────────────────────────────────────────────────
  ipcMain.handle('window:minimize', () => {
    BrowserWindow.getFocusedWindow()?.minimize()
  })

  ipcMain.handle('window:maximize', () => {
    const win = BrowserWindow.getFocusedWindow()
    if (win?.isMaximized()) {
      win.unmaximize()
    } else {
      win?.maximize()
    }
  })

  ipcMain.handle('window:close', () => {
    BrowserWindow.getFocusedWindow()?.close()
  })

  ipcMain.handle('window:isMaximized', () => {
    return BrowserWindow.getFocusedWindow()?.isMaximized() ?? false
  })

  // ── File operations ───────────────────────────────────────────────────────
  ipcMain.handle('file:pick', async (_, options?: { types?: string[] }) => {
    const result = await dialog.showOpenDialog({
      properties: ['openFile', 'multiSelections'],
      filters: [
        { name: 'Images', extensions: ['png', 'jpg', 'jpeg', 'gif', 'webp', 'bmp'] },
        { name: 'Office Documents', extensions: ['pdf', 'docx', 'pptx', 'xlsx'] },
        { name: 'Text Files', extensions: ['txt', 'md', 'py', 'ts', 'js', 'jsx', 'tsx', 'json', 'html', 'css', 'scss', 'yaml', 'yml', 'toml', 'xml', 'csv', 'log', 'sh', 'bash', 'zsh', 'sql', 'go', 'rs', 'java', 'c', 'cpp', 'h', 'hpp', 'swift', 'kt', 'rb', 'php', 'pl', 'lua', 'r', 'scala'] },
        { name: 'All Files', extensions: ['*'] },
      ],
    })
    if (result.canceled || result.filePaths.length === 0) {
      return []
    }
    return result.filePaths.map((filePath) => {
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
      const mimeTypes: Record<string, string> = {
        '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg',
        '.gif': 'image/gif', '.webp': 'image/webp', '.bmp': 'image/bmp',
        '.pdf': 'application/pdf', '.docx': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
        '.pptx': 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
        '.xlsx': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        '.txt': 'text/plain', '.md': 'text/markdown', '.py': 'text/x-python',
      }
      return {
        id: crypto.randomUUID(),
        name,
        type: isImage ? 'image' : 'text',
        size: stat.size,
        path: filePath,
        mimeType: mimeTypes[ext] ?? (isImage ? `image/${ext.slice(1)}` : 'text/plain'),
      }
    }).filter(Boolean)
  })

  ipcMain.handle('file:read', async (_, file: { path?: string; type: string; name: string }) => {
    if (!file.path) {
      return { ...file, error: 'no path provided' }
    }
    try {
      const ext = path.extname(file.name).toLowerCase()
      const buf = fs.readFileSync(file.path)

      if (file.type === 'image') {
        const mimeMap: Record<string, string> = {
          png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg',
          gif: 'image/gif', webp: 'image/webp', bmp: 'image/bmp',
        }
        const mime = mimeMap[ext] ?? 'image/png'
        return { ...file, dataUrl: `data:${mime};base64,${buf.toString('base64')}` }
      }

      // ── PDF ──────────────────────────────────────────────────────────────
      if (ext === '.pdf') {
        try {
          const parsed = await pdfParse(buf)
          return { ...file, content: `[PDF: ${file.name}]\n${parsed.text}` }
        } catch (err) {
          log.error('[file:read PDF]', err)
          return { ...file, content: `[PDF 解析失败: ${file.name}]` }
        }
      }

      // ── DOCX ────────────────────────────────────────────────────────────
      if (ext === '.docx') {
        try {
          const result = await mammoth.extractRawText({ buffer: buf })
          return { ...file, content: `[Word: ${file.name}]\n${result.value}` }
        } catch (err) {
          log.error('[file:read DOCX]', err)
          return { ...file, content: `[Word 文档解析失败: ${file.name}]` }
        }
      }

      // ── XLSX ────────────────────────────────────────────────────────────
      if (ext === '.xlsx') {
        try {
          const workbook = XLSX.read(buf, { type: 'buffer', cellText: true, cellNF: true })
          const lines: string[] = []
          for (const sheetName of workbook.SheetNames) {
            const sheet = workbook.Sheets[sheetName]
            const csv = XLSX.utils.sheet_to_csv(sheet)
            lines.push(`=== Sheet: ${sheetName} ===`)
            lines.push(csv)
          }
          return { ...file, content: `[Excel: ${file.name}]\n${lines.join('\n')}` }
        } catch (err) {
          log.error('[file:read XLSX]', err)
          return { ...file, content: `[Excel 解析失败: ${file.name}]` }
        }
      }

      // ── PPTX ────────────────────────────────────────────────────────────
      if (ext === '.pptx') {
        try {
          const zip = await JSZip.loadAsync(buf)
          const slideTexts: string[] = []
          const slideFiles = Object.keys(zip.files)
            .filter((name) => /^ppt\/slides\/slide\d+\.xml$/.test(name))
            .sort()

          for (const slidePath of slideFiles) {
            const xml = await zip.files[slidePath].async('string')
            // Extract text from XML by stripping tags
            const text = xml
              .replace(/<[^>]+>/g, ' ')
              .replace(/&lt;/g, '<').replace(/&gt;/g, '>')
              .replace(/&amp;/g, '&').replace(/&quot;/g, '"')
              .replace(/\s+/g, ' ')
              .trim()
            if (text) slideTexts.push(`Slide ${slideTexts.length + 1}: ${text}`)
          }

          if (slideTexts.length === 0) {
            return { ...file, content: `[PowerPoint: ${file.name}]（未提取到文本内容）` }
          }
          return { ...file, content: `[PowerPoint: ${file.name}]\n${slideTexts.join('\n\n')}` }
        } catch (err) {
          log.error('[file:read PPTX]', err)
          return { ...file, content: `[PowerPoint 解析失败: ${file.name}]` }
        }
      }

      // ── Plain text fallback ──────────────────────────────────────────────
      let content: string
      try {
        content = buf.toString('utf-8')
      } catch {
        content = `[binary file: ${file.name}, ${buf.byteLength} bytes — cannot display as text]`
      }
      return { ...file, content }
    } catch (err) {
      log.error('[file:read]', err)
      return { ...file, error: String(err) }
    }
  })
}
