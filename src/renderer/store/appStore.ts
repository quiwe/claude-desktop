import { create } from 'zustand'
import type { Conversation, Message, LogEntry, Settings, SystemMessage, LocalProviderConfig, AttachedFile } from '../types'

const DEFAULT_SETTINGS: Settings = {
  claudeCliPath: '/opt/homebrew/bin/claude',
  apiKey: '',
  model: '',
  systemPrompt: '',
  theme: 'dark',
  fontSize: 14,
  streamSpeed: 'normal',
  envConfig: '',
  localProvider: {
    id: 'ollama',
    baseUrl: 'http://127.0.0.1:11434',
    apiKey: '',
    model: '',
    enabled: false,
  },
}

export type ConnectionStatus = 'connected' | 'disconnected' | 'error' | 'unknown'

interface SkillMeta {
  name: string
  description: string
  priority: number
  tags: string[]
  hidden: boolean
  multiEnable: boolean
}

interface AppStore {
  // System messages
  systemMessages: SystemMessage[]
  addSystemMessage: (msg: SystemMessage) => void
  dismissSystemMessage: (id: string) => void
  clearSystemMessages: () => void

  // Conversations
  conversations: Conversation[]
  activeId: string | null
  setConversations: (convs: Conversation[]) => void
  addConversation: (conv: Conversation) => void
  deleteConversation: (id: string) => void
  renameConversation: (id: string, title: string) => void
  setActiveId: (id: string | null) => void
  appendMessage: (convId: string, msg: Message) => void
  patchMessage: (convId: string, msgId: string, patch: Partial<Message>) => void
  updateLastMessage: (convId: string, content: string) => void
  commitStreamingMessage: (convId: string, finalContent: string) => void

  // Streaming
  isStreaming: boolean
  setStreaming: (v: boolean) => void
  currentContent: string
  setCurrentContent: (c: string) => void
  clearCurrentContent: () => void

  // Logs
  logs: LogEntry[]
  logPanelOpen: boolean
  addLog: (entry: LogEntry) => void
  clearLogs: () => void
  toggleLogPanel: () => void

  // Settings
  settings: Settings
  setSettings: (s: Settings) => void
  updateSettings: (patch: Partial<Settings>) => void
  settingsOpen: boolean
  setSettingsOpen: (v: boolean) => void

  // Status
  status: { text: string; level: 'info' | 'warning' | 'error' }
  setStatus: (s: { text: string; level: 'info' | 'warning' | 'error' }) => void

  // Local provider
  localConnectionStatus: ConnectionStatus
  setLocalConnectionStatus: (v: ConnectionStatus) => void

  // Skills
  activeSkills: string[]
  setActiveSkills: (names: string[]) => void
  availableSkills: SkillMeta[]
  setAvailableSkills: (skills: SkillMeta[]) => void

  // Attached files
  attachedFiles: AttachedFile[]
  addAttachedFiles: (files: AttachedFile[]) => void
  removeAttachedFile: (id: string) => void
  clearAttachedFiles: () => void

  // Skill settings
  skillSettings: Record<string, boolean>
  skillPanelOpen: boolean
  setSkillSettings: (settings: Record<string, boolean>) => void
  setSkillPanelOpen: (v: boolean) => void

  // Skill creation
  skillCreating: boolean
  setSkillCreating: (v: boolean) => void
}

export const useStore = create<AppStore>((set, get) => ({
  systemMessages: [],
  addSystemMessage: (msg) => set((s) => ({ systemMessages: [...s.systemMessages, msg] })),
  dismissSystemMessage: (id) => set((s) => ({ systemMessages: s.systemMessages.filter((m) => m.id !== id) })),
  clearSystemMessages: () => set({ systemMessages: [] }),

  conversations: [],
  activeId: null,
  setConversations: (convs) => set({ conversations: convs }),
  addConversation: (conv) => set((s) => ({ conversations: [conv, ...s.conversations] })),
  deleteConversation: (id) =>
    set((s) => {
      const convs = s.conversations.filter((c) => c.id !== id)
      const activeId = s.activeId === id ? (convs[0]?.id ?? null) : s.activeId
      return { conversations: convs, activeId }
    }),
  renameConversation: (id, title) =>
    set((s) => ({
      conversations: s.conversations.map((c) =>
        c.id === id ? { ...c, title, updatedAt: Date.now() } : c,
      ),
    })),
  setActiveId: (id) => set({ activeId: id }),
  appendMessage: (convId, msg) =>
    set((s) => ({
      conversations: s.conversations.map((c) =>
        c.id === convId ? { ...c, messages: [...c.messages, msg], updatedAt: Date.now() } : c,
      ),
    })),
  patchMessage: (convId: string, msgId: string, patch: Partial<Message>) =>
    set((s) => ({
      conversations: s.conversations.map((c) =>
        c.id === convId
          ? { ...c, messages: c.messages.map((m) => (m.id === msgId ? { ...m, ...patch } : m)), updatedAt: Date.now() }
          : c,
      ),
    })),
  updateLastMessage: (convId, content) =>
    set((s) => ({
      conversations: s.conversations.map((c) => {
        if (c.id !== convId) return c
        const msgs = [...c.messages]
        if (msgs.length > 0) msgs[msgs.length - 1] = { ...msgs[msgs.length - 1], content }
        return { ...c, messages: msgs }
      }),
    })),
  commitStreamingMessage: (convId, content) =>
    set((s) => {
      const conv = s.conversations.find((c) => c.id === convId)
      if (!conv) return {}
      const msgs = [...conv.messages]
      if (msgs.length > 0 && msgs[msgs.length - 1].role === 'assistant') {
        msgs[msgs.length - 1] = { ...msgs[msgs.length - 1], content }
      }
      return {
        conversations: s.conversations.map((c) =>
          c.id === convId ? { ...c, messages: msgs, updatedAt: Date.now() } : c,
        ),
      }
    }),

  isStreaming: false,
  setStreaming: (v) => set({ isStreaming: v }),
  currentContent: '',
  setCurrentContent: (c) => set({ currentContent: c }),
  clearCurrentContent: () => set({ currentContent: '' }),

  logs: [],
  logPanelOpen: false,
  addLog: (entry) => set((s) => ({ logs: [...s.logs, entry] })),
  clearLogs: () => set({ logs: [] }),
  toggleLogPanel: () => set((s) => ({ logPanelOpen: !s.logPanelOpen })),

  settings: DEFAULT_SETTINGS,
  setSettings: (s) => set({ settings: s }),
  updateSettings: (patch) => set((s) => ({ settings: { ...s.settings, ...patch } })),
  settingsOpen: false,
  setSettingsOpen: (v) => set({ settingsOpen: v }),

  status: { text: '', level: 'info' },
  setStatus: (status) => set({ status }),

  localConnectionStatus: 'unknown',
  setLocalConnectionStatus: (v) => set({ localConnectionStatus: v }),

  activeSkills: [],
  setActiveSkills: (names) => set({ activeSkills: names }),
  availableSkills: [],
  setAvailableSkills: (skills) => set({ availableSkills: skills }),

  attachedFiles: [],
  addAttachedFiles: (files) => set((s) => ({ attachedFiles: [...s.attachedFiles, ...files] })),
  removeAttachedFile: (id) => set((s) => ({ attachedFiles: s.attachedFiles.filter((f) => f.id !== id) })),
  clearAttachedFiles: () => set({ attachedFiles: [] }),

  skillSettings: {},
  setSkillSettings: (settings) => set({ skillSettings: settings }),
  skillPanelOpen: false,
  setSkillPanelOpen: (v) => set({ skillPanelOpen: v }),

  skillCreating: false,
  setSkillCreating: (v) => set({ skillCreating: v }),
}))
