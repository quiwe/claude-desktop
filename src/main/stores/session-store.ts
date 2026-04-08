/**
 * Maoqiu Claude — Session 会话存储模块
 * 基于 electron-store 的增强版会话持久化，支持：
 * - 多会话管理（列表、增删改）
 * - 单会话元数据（标题、创建时间、更新时间）
 * - 会话搜索（标题 + 内容全文）
 * - 自动保存草稿
 * - 会话快照（用于崩溃恢复）
 */

import Store from 'electron-store'
import log from 'electron-log'
import fs from 'fs'
import path from 'path'

// ─── Types ─────────────────────────────────────────────────────────────────

export interface SessionMessage {
  id: string
  role: 'user' | 'assistant'
  content: string
  timestamp: number
  isError?: boolean
  attachments?: AttachedFileMeta[]
  skillSaveable?: SkillData
}

export interface AttachedFileMeta {
  id: string
  name: string
  type: 'text' | 'image'
  size: number
  path?: string
  mimeType?: string
}

export interface SkillData {
  name: string
  description: string
  instruction: string
  tags: string[]
  triggers: Array<{ keyword?: string; regex?: string; field?: string }>
  priority: number
  hidden: boolean
}

export interface Session {
  id: string
  title: string
  messages: SessionMessage[]
  createdAt: number
  updatedAt: number
  /** 标签，用于分类 */
  tags?: string[]
  /** 固定会话（不自动清理） */
  pinned?: boolean
  /** 模型 ID */
  modelId?: string
  /** Provider ID */
  providerId?: string
  /** 已读标记 */
  read?: boolean
}

interface SessionStoreSchema {
  sessions: Session[]
  /** 当前活跃会话 ID */
  activeSessionId: string | null
  /** 草稿（未发送的消息，按 sessionId 存储） */
  drafts: Record<string, string>
  /** 会话序号（用于生成默认标题） */
  sessionCounter: number
  /** 崩溃恢复快照 */
  snapshot: {
    sessionId: string
    messages: SessionMessage[]
    timestamp: number
  } | null
}

// ─── Default ────────────────────────────────────────────────────────────────

function defaultSession(): Session {
  return {
    id: crypto.randomUUID(),
    title: '',
    messages: [],
    createdAt: Date.now(),
    updatedAt: Date.now(),
    tags: [],
    pinned: false,
    read: true,
  }
}

// ─── Store ────────────────────────────────────────────────────────────────

const store = new Store<SessionStoreSchema>({
  name: 'sessions',
  defaults: {
    sessions: [],
    activeSessionId: null,
    drafts: {},
    sessionCounter: 0,
    snapshot: null,
  },
})

// ─── Session CRUD ─────────────────────────────────────────────────────────

/**
 * 创建新会话
 */
export function createSession(override: Partial<Session> = {}): Session {
  const counter = store.get('sessionCounter') + 1
  store.set('sessionCounter', counter)

  const session: Session = {
    ...defaultSession(),
    title: `新对话 ${counter}`,
    ...override,
    id: override.id ?? crypto.randomUUID(),
  }

  const sessions = store.get('sessions')
  store.set('sessions', [session, ...sessions])
  store.set('activeSessionId', session.id)

  log.info('[SessionStore] 创建会话:', session.id, session.title)
  return session
}

/**
 * 获取所有会话（不含 messages 内容，仅元数据）
 */
export function listSessions(): Omit<Session, 'messages'>[] {
  const sessions = store.get('sessions')
  return sessions.map(({ messages, ...meta }) => meta)
}

/**
 * 获取所有会话（含 messages，用于聊天界面）
 */
export function getAllSessions(): Session[] {
  return store.get('sessions')
}

/**
 * 根据 ID 获取单个会话
 */
export function getSession(id: string): Session | undefined {
  return store.get('sessions').find(s => s.id === id)
}

/**
 * 获取当前活跃会话
 */
export function getActiveSession(): Session | undefined {
  const activeId = store.get('activeSessionId')
  if (!activeId) return undefined
  return getSession(activeId)
}

/**
 * 设置当前活跃会话
 */
export function setActiveSession(id: string): void {
  store.set('activeSessionId', id)
  // 标记为已读
  updateSession(id, { read: true })
}

/**
 * 更新会话（部分更新）
 */
export function updateSession(id: string, patch: Partial<Session>): Session | null {
  const sessions = store.get('sessions')
  const idx = sessions.findIndex(s => s.id === id)
  if (idx === -1) return null

  const updated: Session = {
    ...sessions[idx],
    ...patch,
    updatedAt: Date.now(),
  }
  sessions[idx] = updated

  store.set('sessions', sessions)
  return updated
}

/**
 * 删除会话
 */
export function deleteSession(id: string): boolean {
  const sessions = store.get('sessions')
  const filtered = sessions.filter(s => s.id !== id)
  if (filtered.length === sessions.length) return false

  store.set('sessions', filtered)

  // 如果删除的是当前活跃会话，切换到第一个
  if (store.get('activeSessionId') === id) {
    store.set('activeSessionId', filtered[0]?.id ?? null)
  }

  // 清理草稿
  const drafts = { ...store.get('drafts') }
  delete drafts[id]
  store.set('drafts', drafts)

  log.info('[SessionStore] 删除会话:', id)
  return true
}

/**
 * 清空所有会话（保留 pinned）
 */
export function clearSessions(): void {
  const sessions = store.get('sessions').filter(s => s.pinned)
  store.set('sessions', sessions)
  store.set('drafts', {})
  log.info('[SessionStore] 清空会话，保留 pinned')
}

// ─── Message Operations ────────────────────────────────────────────────────

/**
 * 追加消息到指定会话
 */
export function appendMessage(sessionId: string, message: SessionMessage): Session | null {
  const sessions = store.get('sessions')
  const idx = sessions.findIndex(s => s.id === sessionId)
  if (idx === -1) return null

  sessions[idx].messages.push(message)
  sessions[idx].updatedAt = Date.now()

  // 自动生成标题（第一条用户消息的前 50 字）
  if (sessions[idx].messages.length === 1 && message.role === 'user') {
    sessions[idx].title = message.content.slice(0, 50) || '新对话'
  }

  store.set('sessions', sessions)
  return sessions[idx]
}

/**
 * 更新指定会话的最后一条消息（用于流式更新）
 */
export function patchLastMessage(sessionId: string, patch: Partial<SessionMessage>): Session | null {
  const sessions = store.get('sessions')
  const idx = sessions.findIndex(s => s.id === sessionId)
  if (idx === -1) return null

  const msgs = sessions[idx].messages
  if (msgs.length === 0) return sessions[idx]

  const lastIdx = msgs.length - 1
  msgs[lastIdx] = { ...msgs[lastIdx], ...patch }
  sessions[idx].updatedAt = Date.now()

  store.set('sessions', sessions)
  return sessions[idx]
}

/**
 * 删除指定会话的最后一条消息（取消发送时回退）
 */
export function popLastMessage(sessionId: string): Session | null {
  const sessions = store.get('sessions')
  const idx = sessions.findIndex(s => s.id === sessionId)
  if (idx === -1) return null

  sessions[idx].messages.pop()
  sessions[idx].updatedAt = Date.now()

  store.set('sessions', sessions)
  return sessions[idx]
}

// ─── Search ────────────────────────────────────────────────────────────────

/**
 * 搜索会话（标题 + 消息内容）
 */
export function searchSessions(query: string): Omit<Session, 'messages'>[] {
  if (!query.trim()) return listSessions()

  const lower = query.toLowerCase()
  return store.get('sessions')
    .filter(s => {
      if (s.title.toLowerCase().includes(lower)) return true
      return s.messages.some(m => m.content.toLowerCase().includes(lower))
    })
    .map(({ messages, ...meta }) => meta)
}

// ─── Draft ────────────────────────────────────────────────────────────────

export function saveDraft(sessionId: string, content: string): void {
  const drafts = { ...store.get('drafts'), [sessionId]: content }
  store.set('drafts', drafts)
}

export function loadDraft(sessionId: string): string {
  return store.get('drafts')[sessionId] ?? ''
}

export function clearDraft(sessionId: string): void {
  const drafts = { ...store.get('drafts') }
  delete drafts[sessionId]
  store.set('drafts', drafts)
}

// ─── Snapshot（崩溃恢复）───────────────────────────────────────────────────

/**
 * 保存当前聊天快照（用于崩溃后恢复）
 */
export function saveSnapshot(sessionId: string, messages: SessionMessage[]): void {
  store.set('snapshot', { sessionId, messages, timestamp: Date.now() })
  log.info('[SessionStore] 快照已保存:', sessionId)
}

/**
 * 获取崩溃恢复快照
 */
export function getSnapshot(): SessionStoreSchema['snapshot'] {
  return store.get('snapshot')
}

/**
 * 清除快照
 */
export function clearSnapshot(): void {
  store.set('snapshot', null)
}

/**
 * 从快照恢复会话
 */
export function restoreFromSnapshot(): Session | null {
  const snap = getSnapshot()
  if (!snap) return null

  const sessions = store.get('sessions')
  const idx = sessions.findIndex(s => s.id === snap.sessionId)

  if (idx !== -1) {
    // 追加快照消息到现有会话
    sessions[idx].messages.push(...snap.messages)
    sessions[idx].updatedAt = Date.now()
    store.set('sessions', sessions)
  } else {
    // 创建新会话
    createSession({ id: snap.sessionId, messages: snap.messages, title: '（已恢复会话）' })
  }

  clearSnapshot()
  log.info('[SessionStore] 从快照恢复会话:', snap.sessionId)
  return getSession(snap.sessionId) ?? null
}

// ─── Export / Import ─────────────────────────────────────────────────────

/**
 * 导出会话为 JSON 文件
 */
export function exportSession(sessionId: string): string | null {
  const session = getSession(sessionId)
  if (!session) return null
  return JSON.stringify(session, null, 2)
}

/**
 * 从 JSON 导入会话
 */
export function importSession(json: string): Session | null {
  try {
    const parsed = JSON.parse(json) as Session
    if (!parsed.id || !Array.isArray(parsed.messages)) return null
    const session: Session = {
      ...defaultSession(),
      ...parsed,
      id: crypto.randomUUID(), // 分配新 ID
      createdAt: Date.now(),
      updatedAt: Date.now(),
    }
    const sessions = store.get('sessions')
    store.set('sessions', [session, ...sessions])
    return session
  } catch (err) {
    log.error('[SessionStore] 导入会话失败:', err)
    return null
  }
}
