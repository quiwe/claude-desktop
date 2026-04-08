/**
 * Maoqiu Claude — Tauri Command 接口层
 * 对应 src-tauri/src/commands.rs 的 TypeScript 前端 SDK
 *
 * 如果未来迁移到 Tauri，此文件提供与 Electron IPC 同构的调用接口
 * 使用 @tauri-apps/api/command 调用 Rust 后端命令
 *
 * 当前保留为空壳，Tauri 迁移时填充具体实现
 */

// ─── Tauri Command Names ────────────────────────────────────────────────────
//
// 对应 src-tauri/src/commands.rs 中定义的命令
// 以下为命名常量，避免硬编码字符串
//
// #[tauri::command] async fn settings_get() -> Result<Settings, String>
// #[tauri::command] async fn settings_set(patch: SettingsPatch) -> Result<Settings, String>
// #[tauri::command] async fn session_list() -> Result<Vec<SessionMeta>, String>
// #[tauri::command] async fn session_get(id: String) -> Result<Session, String>
// #[tauri::command] async fn session_create() -> Result<Session, String>
// #[tauri::command] async fn message_append() -> Result<(), String>
// ...

// ─── 空壳标记（迁移时填充）───────────────────────────────────────────────

/**
 * Tauri Command 调用占位模块
 *
 * 当前项目基于 Electron，此文件用于标记 Tauri 迁移时的接口契约。
 * 迁移步骤：
 * 1. 将 src-tauri/src/commands.rs 中所有 #[tauri::command] 填充具体实现
 * 2. 将 src/renderer/ipc/tauri-commands.ts 中的空壳替换为真实调用
 *
 * 示例（Tauri 迁移后）：
 *
 * ```ts
 * import { invoke } from '@tauri-apps/api/tauri'
 *
 * export async function settingsGet(): Promise<Settings> {
 *   return invoke('settings_get')
 * }
 *
 * export async function settingsSet(patch: Partial<Settings>): Promise<Settings> {
 *   return invoke('settings_set', { patch })
 * }
 *
 * export async function chatSend(payload: ChatPayload): Promise<void> {
 *   return invoke('chat_send', { payload })
 * }
 * ```
 */

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const TAURI_NOT_READY = () => new Error('Tauri command called before migration — this is an Electron build')

export const tauriCommands = {
  settings: {
    get: async (): Promise<unknown> => { throw TAURI_NOT_READY() },
    set: async (patch: unknown): Promise<unknown> => { throw TAURI_NOT_READY() },
    reset: async (): Promise<unknown> => { throw TAURI_NOT_READY() },
  },
  session: {
    list: async (): Promise<unknown[]> => { throw TAURI_NOT_READY() },
    get: async (id: string): Promise<unknown> => { throw TAURI_NOT_READY() },
    create: async (override?: unknown): Promise<unknown> => { throw TAURI_NOT_READY() },
    delete: async (id: string): Promise<boolean> => { throw TAURI_NOT_READY() },
    search: async (query: string): Promise<unknown[]> => { throw TAURI_NOT_READY() },
  },
  message: {
    append: async (sessionId: string, message: unknown): Promise<void> => { throw TAURI_NOT_READY() },
    patchLast: async (sessionId: string, patch: unknown): Promise<void> => { throw TAURI_NOT_READY() },
  },
  chat: {
    send: async (payload: unknown): Promise<void> => { throw TAURI_NOT_READY() },
    cancel: async (): Promise<void> => { throw TAURI_NOT_READY() },
  },
  skills: {
    list: async (): Promise<unknown[]> => { throw TAURI_NOT_READY() },
    reload: async (): Promise<string[]> => { throw TAURI_NOT_READY() },
    save: async (skill: unknown): Promise<{ ok: boolean; error?: string }> => { throw TAURI_NOT_READY() },
  },
  prompt: {
    list: async (): Promise<unknown[]> => { throw TAURI_NOT_READY() },
    use: async (id: string, variables?: Record<string, string>): Promise<string | null> => { throw TAURI_NOT_READY() },
  },
  window: {
    minimize: async (): Promise<void> => { throw TAURI_NOT_READY() },
    maximize: async (): Promise<void> => { throw TAURI_NOT_READY() },
    close: async (): Promise<void> => { throw TAURI_NOT_READY() },
  },
  app: {
    info: async (): Promise<unknown> => { throw TAURI_NOT_READY() },
  },
}
