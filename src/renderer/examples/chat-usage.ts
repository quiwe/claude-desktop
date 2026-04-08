/**
 * Maoqiu Claude — 前端聊天页调用示例
 *
 * 展示如何在 React 组件中调用 sendChatMessage，
 * 处理流式响应、自动保存会话、错误恢复
 *
 * 使用方式参考：
 * import { useChatSession } from '../hooks/useChatSession'
 * import { usePromptLibrary } from '../hooks/usePromptLibrary'
 */

import { useState, useCallback, useRef, useEffect } from 'react'
import { ipcClient } from '../ipc/electron-client'
import type {
  Session, SessionMessage, ChatPayload,
  PromptTemplate, FileAttachment,
} from '../ipc/electron-client'

// ─── useChatSession Hook ──────────────────────────────────────────────────

/**
 * 会话管理 Hook
 * 封装会话创建、消息发送、流式接收的完整生命周期
 *
 * 用法：
 * ```tsx
 * const {
 *   session, messages, isStreaming,
 *   sendMessage, cancelMessage, createNewSession,
 * } = useChatSession()
 * ```
 */
export function useChatSession() {
  const [session, setSession] = useState<Session | null>(null)
  const [messages, setMessages] = useState<SessionMessage[]>([])
  const [isStreaming, setIsStreaming] = useState(false)
  const [error, setError] = useState<string | null>(null)

  // 当前消息内容（流式更新时使用）
  const [currentContent, setCurrentContent] = useState('')

  // IPC 订阅清理函数
  const unsubDeltaRef = useRef<(() => void) | null>(null)
  const unsubDoneRef = useRef<(() => void) | null>(null)
  const unsubErrorRef = useRef<(() => void) | null>(null)

  // ── 订阅 IPC 事件 ───────────────────────────────────────────────────────

  useEffect(() => {
    // 避免重复订阅
    unsubDeltaRef.current?.()
    unsubDoneRef.current?.()
    unsubErrorRef.current?.()

    unsubDeltaRef.current = window.electronAPI.onAssistantDelta((content: string) => {
      setCurrentContent(prev => prev + content)
    })

    unsubDoneRef.current = window.electronAPI.onAssistantDone(({ exitCode }: { exitCode: number }) => {
      if (exitCode === 0 && session) {
        // 追加最终内容到消息列表
        setMessages(prev => {
          const updated = [...prev]
          if (updated.length > 0 && updated[updated.length - 1].role === 'assistant') {
            updated[updated.length - 1] = {
              ...updated[updated.length - 1],
              content: currentContent,
            }
          }
          return updated
        })
        // 持久化会话
        window.electronAPI.saveConversations?.([])
      } else if (exitCode !== 0) {
        setError(`请求失败，exitCode: ${exitCode}`)
      }
      setIsStreaming(false)
      setCurrentContent('')
      // 清理快照
      ipcClient.snapshot.clear()
    })

    unsubErrorRef.current = window.electronAPI.onError(({ message }: { message: string }) => {
      setError(message)
      setIsStreaming(false)
      setCurrentContent('')
    })

    return () => {
      unsubDeltaRef.current?.()
      unsubDoneRef.current?.()
      unsubErrorRef.current?.()
    }
  }, [session, currentContent])

  // ── 创建新会话 ───────────────────────────────────────────────────────────

  const createNewSession = useCallback(async () => {
    const newSession = await ipcClient.session.create()
    setSession(newSession)
    setMessages(newSession.messages)
    setError(null)
    setCurrentContent('')
    return newSession
  }, [])

  // ── 加载已有会话 ─────────────────────────────────────────────────────────

  const loadSession = useCallback(async (id: string) => {
    const s = await ipcClient.session.get(id)
    if (s) {
      setSession(s)
      setMessages(s.messages)
      setError(null)
      setCurrentContent('')
    }
  }, [])

  // ── 发送消息 ─────────────────────────────────────────────────────────────

  const sendMessage = useCallback(async (
    prompt: string,
    options: {
      attachments?: FileAttachment[]
      modelId?: string
      providerId?: string
      systemPrompt?: string
    } = {},
  ) => {
    if (!session) {
      // 自动创建新会话
      await createNewSession()
    }

    const currentSession = session ?? await ipcClient.session.create()
    if (!session) {
      setSession(currentSession)
    }

    const userMsg: SessionMessage = {
      id: crypto.randomUUID(),
      role: 'user',
      content: prompt,
      timestamp: Date.now(),
      attachments: options.attachments,
    }

    const assistantMsg: SessionMessage = {
      id: crypto.randomUUID(),
      role: 'assistant',
      content: '',
      timestamp: Date.now(),
    }

    // 乐观更新 UI
    setMessages(prev => [...prev, userMsg, assistantMsg])
    setIsStreaming(true)
    setError(null)
    setCurrentContent('')

    // 保存快照（崩溃恢复）
    await ipcClient.snapshot.save(currentSession.id, [...messages, userMsg, assistantMsg])

    // 调用 IPC 发送
    const payload: ChatPayload = {
      prompt,
      sessionId: currentSession.id,
      attachments: options.attachments,
    }
    await ipcClient.chat.send(payload)
  }, [session, messages, createNewSession])

  // ── 取消生成 ─────────────────────────────────────────────────────────────

  const cancelMessage = useCallback(async () => {
    await ipcClient.chat.cancel()
    setIsStreaming(false)
    setCurrentContent('')

    // 回退：删除最后一条空的 assistant 消息
    if (session) {
      await ipcClient.message.popLast(session.id)
      setMessages(prev => prev.slice(0, -1))
    }
  }, [session])

  // ── 流式内容（实时预览） ─────────────────────────────────────────────────

  const streamingPreview = isStreaming ? currentContent : ''

  return {
    session,
    messages,
    isStreaming,
    error,
    streamingPreview,
    createNewSession,
    loadSession,
    sendMessage,
    cancelMessage,
  }
}

// ─── usePromptLibrary Hook ─────────────────────────────────────────────────

/**
 * 提示词库 Hook
 *
 * 用法：
 * ```tsx
 * const {
 *   templates, categories, recentTemplates,
 *   useTemplate, createTemplate, deleteTemplate,
 * } = usePromptLibrary()
 * ```
 */
export function usePromptLibrary() {
  const [templates, setTemplates] = useState<PromptTemplate[]>([])
  const [categories, setCategories] = useState<string[]>([])
  const [recentTemplates, setRecentTemplates] = useState<PromptTemplate[]>([])
  const [loading, setLoading] = useState(false)

  const loadAll = useCallback(async () => {
    setLoading(true)
    try {
      const [all, cats, recent] = await Promise.all([
        ipcClient.prompt.list(),
        ipcClient.prompt.categories(),
        ipcClient.prompt.recent(5),
      ])
      setTemplates(all)
      setCategories(cats)
      setRecentTemplates(recent)
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => { loadAll() }, [loadAll])

  const useTemplate = useCallback(async (
    id: string,
    variables?: Record<string, string>,
  ): Promise<string | null> => {
    const result = await ipcClient.prompt.use(id, variables)
    // 刷新 recent
    const recent = await ipcClient.prompt.recent(5)
    setRecentTemplates(recent)
    return result
  }, [])

  const createTemplate = useCallback(async (
    patch: Omit<PromptTemplate, 'id' | 'builtin' | 'order' | 'createdAt' | 'usageCount'>,
  ) => {
    const created = await ipcClient.prompt.create(patch)
    setTemplates(prev => [...prev, created])
    return created
  }, [])

  const deleteTemplate = useCallback(async (id: string) => {
    const ok = await ipcClient.prompt.delete(id)
    if (ok) setTemplates(prev => prev.filter(t => t.id !== id))
    return ok
  }, [])

  return {
    templates,
    categories,
    recentTemplates,
    loading,
    useTemplate,
    createTemplate,
    deleteTemplate,
    refresh: loadAll,
  }
}

// ─── sendChatMessage 独立函数（无 Hook）───────────────────────────────────

/**
 * 最简调用方式：直接发送消息，无需 Hook
 *
 * 用法：
 * ```ts
 * const response = await sendChatMessage('你好', {
 *   sessionId: 'xxx-xxx',
 *   attachments: [],
 * })
 * ```
 *
 * @param prompt  用户输入
 * @param options.sessionId   会话 ID（会自动创建新会话）
 * @param options.attachments 附件列表
 * @param options.onDelta     流式内容回调
 * @param options.onDone       完成回调
 * @param options.onError      错误回调
 */
export async function sendChatMessage(
  prompt: string,
  options: {
    sessionId?: string
    attachments?: FileAttachment[]
    onDelta?: (content: string) => void
    onDone?: (exitCode: number) => void
    onError?: (message: string) => void
  } = {},
): Promise<{ sessionId: string }> {
  // 确保有会话
  let sessionId = options.sessionId
  if (!sessionId) {
    const s = await ipcClient.session.create()
    sessionId = s.id
  }

  // 注册一次性监听器
  const cleanupFns: Array<() => void> = []

  const deltaUnsub = window.electronAPI.onAssistantDelta((content: string) => {
    options.onDelta?.(content)
  })
  cleanupFns.push(deltaUnsub)

  const doneUnsub = window.electronAPI.onAssistantDone(({ exitCode }: { exitCode: number }) => {
    options.onDone?.(exitCode)
    cleanupFns.forEach(fn => fn())
  })
  cleanupFns.push(doneUnsub)

  const errorUnsub = window.electronAPI.onError(({ message }: { message: string }) => {
    options.onError?.(message)
  })
  cleanupFns.push(errorUnsub)

  // 发送
  const payload: ChatPayload = {
    prompt,
    sessionId: sessionId!,
    attachments: options.attachments,
  }
  await ipcClient.chat.send(payload)

  return { sessionId: sessionId! }
}

// ─── 完整聊天页面示例组件 ──────────────────────────────────────────────────

/**
 * ```tsx
 * // App.tsx 或 ChatPage.tsx 中：
 *
 * import { useChatSession } from '../examples/chat-usage'
 * import { usePromptLibrary } from '../examples/chat-usage'
 *
 * function ChatPage() {
 *   const {
 *     session, messages, isStreaming, streamingPreview,
 *     sendMessage, cancelMessage, createNewSession,
 *   } = useChatSession()
 *
 *   const [input, setInput] = useState('')
 *
 *   const handleSend = async () => {
 *     if (!input.trim()) return
 *     const text = input
 *     setInput('')
 *     await sendMessage(text)
 *   }
 *
 *   return (
 *     <div>
 *       {/* 消息列表 */}
 *       <div className="messages">
 *         {messages.map(msg => (
 *           <div key={msg.id} className={`message ${msg.role}`}>
 *             {msg.content}
 *           </div>
 *         ))}
 *         {/* 流式预览 */}
 *         {isStreaming && <div className="streaming">{streamingPreview}▊</div>}
 *       </div>
 *
 *       {/* 输入框 */}
 *       <div className="composer">
 *         <textarea
 *           value={input}
 *           onChange={e => setInput(e.target.value)}
 *           onKeyDown={e => {
 *             if (e.key === 'Enter' && !e.shiftKey) {
 *               e.preventDefault()
 *               handleSend()
 *             }
 *           }}
 *         />
 *         <button onClick={handleSend} disabled={isStreaming}>
 *           {isStreaming ? '停止' : '发送'}
 *         </button>
 *         {isStreaming && (
 *           <button onClick={cancelMessage}>取消</button>
 *         )}
 *       </div>
 *     </div>
 *   )
 * }
 * ```
 */

// ─── Prompt Library 面板示例 ───────────────────────────────────────────────

/**
 * ```tsx
 * function PromptLibraryPanel() {
 *   const {
 *     templates, categories, recentTemplates,
 *     useTemplate, createTemplate, deleteTemplate,
 *   } = usePromptLibrary()
 *
 *   const [selectedCategory, setSelectedCategory] = useState<string | null>(null)
 *   const [variables, setVariables] = useState<Record<string, string>>({})
 *
 *   const displayed = selectedCategory
 *     ? templates.filter(t => t.category === selectedCategory)
 *     : templates
 *
 *   const handleUse = async (template: PromptTemplate) => {
 *     // 如果有变量，弹出填写框
 *     const vars = await fillVariables(template)
 *     const result = await useTemplate(template.id, vars)
 *     if (result) {
 *       // 插入到输入框
 *       // onInsertToComposer(result)
 *     }
 *   }
 *
 *   return (
 *     <div className="prompt-library">
 *       <h3>提示词库</h3>
 *       {/* 分类标签 */}
 *       <div className="categories">
 *         <button onClick={() => setSelectedCategory(null)}>全部</button>
 *         {categories.map(cat => (
 *           <button key={cat} onClick={() => setSelectedCategory(cat)}>{cat}</button>
 *         ))}
 *       </div>
 *       {/* 最近使用 */}
 *       {recentTemplates.length > 0 && (
 *         <div className="recent">
 *           <h4>最近使用</h4>
 *           {recentTemplates.map(t => (
 *             <button key={t.id} onClick={() => handleUse(t)}>{t.name}</button>
 *           ))}
 *         </div>
 *       )}
 *       {/* 全部模板 */}
 *       <div className="templates">
 *         {displayed.map(t => (
 *           <div key={t.id} className="template-item">
 *             <div className="template-name">{t.name}</div>
 *             <div className="template-desc">{t.description}</div>
 *             <button onClick={() => handleUse(t)}>使用</button>
 *             {!t.builtin && (
 *               <button onClick={() => deleteTemplate(t.id)}>删除</button>
 *             )}
 *           </div>
 *         ))}
 *       </div>
 *     </div>
 *   )
 * }
 * ```
 */
