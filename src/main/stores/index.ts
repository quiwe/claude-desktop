/**
 * Maoqiu Claude — Stores 统一导出
 */

export {
  // Session
  listSessions, getSession, getActiveSession, setActiveSession,
  createSession, deleteSession, clearSessions,
  appendMessage, patchLastMessage, popLastMessage,
  searchSessions, saveDraft, loadDraft, clearDraft,
  saveSnapshot, getSnapshot, clearSnapshot, restoreFromSnapshot,
  exportSession, importSession,
} from './session-store.js'

export type {
  Session, SessionMessage, AttachedFileMeta, SkillData,
} from './session-store.js'

export {
  // Prompt Library
  getAllTemplates, getTemplatesByCategory, getTemplateById,
  createTemplate, updateTemplate, deleteTemplate,
  getRecentTemplates, useTemplate, extractVariables,
  getAllCategories, addCategory,
} from './prompt-library-store.js'

export type { PromptTemplate } from './prompt-library-store.js'
