/**
 * Maoqiu Claude — Electron IPC 客户端（Renderer 端调用桥接）
 * 所有从 renderer 调用 main 进程的统一接口
 * 对应 src/main/ipc/electron-ipc-handler.ts
 *
 * 使用方式：
 * import { ipcClient } from '../ipc/electron-client'
 * const sessions = await ipcClient.session.list()
 */

import type { ElectronAPI } from '../types'

// 从全局 window.electronAPI 扩展，只引用已声明的类型
declare global {
  interface Window {
    electronAPI: ElectronAPI & {
      // 额外扩展（session / message / prompt / chat / window）
      // Session
      sessionList: () => Promise<SessionMeta[]>
      sessionGet: (id: string) => Promise<Session | null>
      sessionGetActive: () => Promise<Session | null>
      sessionSetActive: (id: string) => Promise<true>
      sessionCreate: (override?: Partial<Session>) => Promise<Session>
      sessionDelete: (id: string) => Promise<boolean>
      sessionClear: () => Promise<void>
      sessionSearch: (query: string) => Promise<SessionMeta[]>
      // Message
      messageAppend: (sessionId: string, message: SessionMessage) => Promise<true>
      messagePatchLast: (sessionId: string, patch: Partial<SessionMessage>) => Promise<true>
      messagePopLast: (sessionId: string) => Promise<true>
      // Draft
      draftSave: (sessionId: string, content: string) => Promise<true>
      draftLoad: (sessionId: string) => Promise<string>
      draftClear: (sessionId: string) => Promise<true>
      // Snapshot
      snapshotSave: (sessionId: string, messages: SessionMessage[]) => Promise<true>
      snapshotGet: () => Promise<Snapshot | null>
      snapshotRestore: () => Promise<Session | null>
      snapshotClear: () => Promise<true>
      // Prompt Library
      promptList: () => Promise<PromptTemplate[]>
      promptByCategory: (category: string) => Promise<PromptTemplate[]>
      promptGet: (id: string) => Promise<PromptTemplate | null>
      promptCreate: (patch: Omit<PromptTemplate, 'id' | 'builtin' | 'order' | 'createdAt' | 'usageCount'>) => Promise<PromptTemplate>
      promptUpdate: (id: string, patch: Partial<PromptTemplate>) => Promise<PromptTemplate | null>
      promptDelete: (id: string) => Promise<boolean>
      promptRecent: (limit?: number) => Promise<PromptTemplate[]>
      promptUse: (id: string, variables?: Record<string, string>) => Promise<string | null>
      promptExtractVars: (content: string) => Promise<string[]>
      promptCategories: () => Promise<string[]>
      // Chat
      chatSend: (payload: ChatPayload) => Promise<true>
      chatCancel: () => Promise<true>
      chatCheckCli: (path: string) => Promise<{ found: boolean; version?: string }>
      // Provider
      providerTest: (config: ProviderConfig) => Promise<{ ok: boolean; error?: string }>
      providerListModels: (config: ProviderConfig) => Promise<{ ok: boolean; models?: string[]; error?: string }>
      // Skills
      skillsGetAll: () => Promise<SkillMeta[]>
      skillsReload: () => Promise<string[]>
      skillsExplain: (prompt: string) => Promise<string>
      skillsGetSettings: () => Promise<Record<string, boolean>>
      skillsSetSettings: (settings: Record<string, boolean>) => Promise<Record<string, boolean>>
      skillsSave: (skill: SkillInput) => Promise<{ ok: boolean; error?: string }>
      // File
      filePick: (options?: { types?: string[] }) => Promise<AttachedFile[]>
      // Window
      windowMinimize: () => Promise<void>
      windowMaximize: () => Promise<void>
      windowClose: () => Promise<void>
      windowIsMaximized: () => Promise<boolean>
      // App
      appInfo: () => Promise<AppInfo>
      shellOpenExternal: (url: string) => Promise<void>
    }
  }
}

// ─── 统一 IPC 客户端对象 ────────────────────────────────────────────────────

export const ipcClient = {
  // ── Session ────────────────────────────────────────────────────────────
  session: {
    list: () => window.electronAPI.sessionList(),
    get: (id: string) => window.electronAPI.sessionGet(id),
    getActive: () => window.electronAPI.sessionGetActive(),
    setActive: (id: string) => window.electronAPI.sessionSetActive(id),
    create: (override?: Partial<Session>) => window.electronAPI.sessionCreate(override),
    delete: (id: string) => window.electronAPI.sessionDelete(id),
    clear: () => window.electronAPI.sessionClear(),
    search: (query: string) => window.electronAPI.sessionSearch(query),
  },

  // ── Message ─────────────────────────────────────────────────────────────
  message: {
    append: (sessionId: string, message: SessionMessage) =>
      window.electronAPI.messageAppend(sessionId, message),
    patchLast: (sessionId: string, patch: Partial<SessionMessage>) =>
      window.electronAPI.messagePatchLast(sessionId, patch),
    popLast: (sessionId: string) =>
      window.electronAPI.messagePopLast(sessionId),
  },

  // ── Draft ──────────────────────────────────────────────────────────────
  draft: {
    save: (sessionId: string, content: string) =>
      window.electronAPI.draftSave(sessionId, content),
    load: (sessionId: string) =>
      window.electronAPI.draftLoad(sessionId),
    clear: (sessionId: string) =>
      window.electronAPI.draftClear(sessionId),
  },

  // ── Snapshot ──────────────────────────────────────────────────────────
  snapshot: {
    save: (sessionId: string, messages: SessionMessage[]) =>
      window.electronAPI.snapshotSave(sessionId, messages),
    get: () => window.electronAPI.snapshotGet(),
    restore: () => window.electronAPI.snapshotRestore(),
    clear: () => window.electronAPI.snapshotClear(),
  },

  // ── Prompt Library ────────────────────────────────────────────────────
  prompt: {
    list: () => window.electronAPI.promptList(),
    byCategory: (category: string) => window.electronAPI.promptByCategory(category),
    get: (id: string) => window.electronAPI.promptGet(id),
    create: (patch: Omit<PromptTemplate, 'id' | 'builtin' | 'order' | 'createdAt' | 'usageCount'>) =>
      window.electronAPI.promptCreate(patch),
    update: (id: string, patch: Partial<PromptTemplate>) =>
      window.electronAPI.promptUpdate(id, patch),
    delete: (id: string) => window.electronAPI.promptDelete(id),
    recent: (limit?: number) => window.electronAPI.promptRecent(limit),
    use: (id: string, variables?: Record<string, string>) =>
      window.electronAPI.promptUse(id, variables),
    extractVars: (content: string) => window.electronAPI.promptExtractVars(content),
    categories: () => window.electronAPI.promptCategories(),
  },

  // ── Chat ───────────────────────────────────────────────────────────────
  chat: {
    send: (payload: ChatPayload) => window.electronAPI.chatSend(payload),
    cancel: () => window.electronAPI.chatCancel(),
    checkCli: (path: string) => window.electronAPI.chatCheckCli(path),
  },

  // ── Provider ───────────────────────────────────────────────────────────
  provider: {
    test: (config: ProviderConfig) => window.electronAPI.providerTest(config),
    listModels: (config: ProviderConfig) => window.electronAPI.providerListModels(config),
  },

  // ── Skills ─────────────────────────────────────────────────────────────
  skills: {
    list: () => window.electronAPI.skillsGetAll(),
    reload: () => window.electronAPI.skillsReload(),
    explain: (prompt: string) => window.electronAPI.skillsExplain(prompt),
    getSettings: () => window.electronAPI.skillsGetSettings(),
    setSettings: (settings: Record<string, boolean>) =>
      window.electronAPI.skillsSetSettings(settings),
    save: (skill: SkillInput) => window.electronAPI.skillsSave(skill),
  },

  // ── File ───────────────────────────────────────────────────────────────
  file: {
    pick: (options?: { types?: string[] }) => window.electronAPI.filePick(options),
  },

  // ── Window ─────────────────────────────────────────────────────────────
  window: {
    minimize: () => window.electronAPI.windowMinimize(),
    maximize: () => window.electronAPI.windowMaximize(),
    close: () => window.electronAPI.windowClose(),
    isMaximized: () => window.electronAPI.windowIsMaximized(),
  },

  // ── App ────────────────────────────────────────────────────────────────
  app: {
    info: () => window.electronAPI.appInfo(),
    openExternal: (url: string) => window.electronAPI.shellOpenExternal(url),
  },
}

// ─── 依赖类型（与 main 端 types.ts 保持同步）───────────────────────────────

export interface Session {
  id: string; title: string; messages: SessionMessage[]
  createdAt: number; updatedAt: number
  tags?: string[]; pinned?: boolean; modelId?: string; providerId?: string; read?: boolean
}

export interface SessionMessage {
  id: string; role: 'user' | 'assistant'; content: string; timestamp: number
  isError?: boolean
  attachments?: AttachedFile[]
  skillSaveable?: SkillInput
}

export interface AttachedFile {
  id: string; name: string; type: 'text' | 'image'; size: number
  content?: string; dataUrl?: string; path?: string; mimeType?: string
}

export interface ChatPayload {
  prompt: string; sessionId: string
  attachments?: AttachedFile[]
}

export interface ProviderConfig {
  id: string; baseUrl: string; apiKey: string; model: string; enabled: boolean
}

export interface Snapshot {
  sessionId: string; messages: SessionMessage[]; timestamp: number
}

export interface PromptTemplate {
  id: string; name: string; category: string; description: string
  content: string; tags: string[]; builtin: boolean; order: number
  createdAt: number; usageCount: number
}

export interface SkillMeta {
  name: string; description: string; priority: number; tags: string[]
  hidden: boolean; multiEnable: boolean
}

export interface SkillInput {
  name: string; description: string; instruction: string
  tags: string[]; triggers: Array<{ keyword?: string; regex?: string; field?: string }>
  priority: number; hidden: boolean
}

export interface AppInfo {
  version: string; name: string; platform: string; arch: string
  electron: string; chrome: string; node: string
}
