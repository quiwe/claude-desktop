# Claude Desktop 项目搭建过程文档

## 一、项目概述

基于 Electron + Vite + React + TypeScript 构建的 macOS AI 聊天桌面客户端，核心功能：

- 调用本地 Claude Code CLI / 本地模型（Ollama / LM Studio）进行 AI 对话
- 消息流式输出（streaming）
- 设置面板（CLI 路径、API Key、主题、系统提示词等）
- 对话历史管理
- 本地模型双支持（Ollama / LM Studio）
- 桌面宠物插件

## 二、技术栈

| 层级 | 技术选型 | 说明 |
|------|----------|------|
| 桌面容器 | Electron 33.x | 主进程 + 渲染进程 |
| 前端框架 | React 19 + TypeScript 5.x | 渲染进程 UI |
| 状态管理 | Zustand | 轻量响应式状态 |
| 构建工具 | electron-vite (基于 Vite 6.x) | 主进程/渲染进程 bundler |
| 样式 | Tailwind CSS v4 + CSS 变量 | 暗色主题、macOS 风格 |
| 持久化 | electron-store | 设置和对话历史 |
| 日志 | electron-log | 主进程日志 |
| 打包 | electron-builder | 打包 macOS .dmg |

## 三、项目结构

```
claude-desktop/
├── package.json
├── electron-builder.json
├── tsconfig.json / tsconfig.node.json
├── vite.config.ts
├── src/
│   ├── main/                    # 主进程
│   │   ├── index.ts             # Electron 入口，窗口创建
│   │   ├── ipc-handlers.ts       # IPC 通道注册
│   │   ├── claude-service.ts    # CLI / MinMax / 本地模型 路由
│   │   ├── settings-store.ts    # electron-store 封装
│   │   ├── conversation-store.ts # 对话持久化
│   │   └── providers/           # 本地模型 Provider 抽象层
│   │       ├── types.ts         # Provider 接口定义
│   │       ├── ollama.ts        # Ollama 实现
│   │       ├── lmstudio.ts      # LM Studio 实现
│   │       └── index.ts         # Provider 工厂注册
│   ├── preload/                  # 预加载脚本
│   │   └── index.ts             # contextBridge 安全桥接
│   └── renderer/                # 渲染进程（Web UI）
│       ├── index.html
│       ├── main.tsx
│       ├── App.tsx              # 根组件 + IPC 事件订阅
│       ├── index.css            # Tailwind + CSS 变量（暗色主题）
│       ├── types/index.ts       # 共享类型定义
│       ├── store/appStore.ts    # Zustand 状态
│       └── components/
│           ├── ChatPane.tsx     # 聊天界面（消息气泡 / 流式输出 / 日志面板）
│           ├── Sidebar.tsx      # 侧边栏（对话列表 / 搜索）
│           ├── SettingsModal.tsx # 设置弹窗（本地模型配置）
│           └── Pet.tsx          # 桌面宠物插件
└── resources/
    └── AppIcon.icns             # macOS 应用图标
```

## 四、搭建步骤

### 1. 初始化项目

```bash
npm create @anthropic-ai/electron-vite-app@latest claude-desktop -- --template react-ts
cd claude-desktop
npm install
```

### 2. 安装依赖

```bash
npm install zustand electron-store electron-log
npm install -D electron-builder
```

### 3. 配置 TypeScript（tsconfig.json）

```json
{
  "compilerOptions": {
    "target": "ES2022",
    "module": "ESNext",
    "moduleResolution": "bundler",
    "strict": true,
    "jsx": "react-jsx",
    "esModuleInterop": true,
    "skipLibCheck": true,
    "resolveJsonModule": true
  }
}
```

### 4. 配置 electron-vite（vite.config.ts）

```typescript
import { defineConfig } from 'electron-vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

export default defineConfig({
  plugins: [react(), tailwindcss()],
  main: { build: { rollupOptions: { external: ['electron', 'electron-store', 'electron-log'] } } },
  preload: { build: { rollupOptions: { external: ['electron'] } } },
  renderer: {},
})
```

## 五、核心模块实现

### 5.1 主进程入口（src/main/index.ts）

```typescript
import { app, BrowserWindow } from 'electron'
import { registerIpcHandlers } from './ipc-handlers.js'
import log from 'electron-log'

log.initialize()
log.info('[App] Starting Claude Desktop...')

let win: BrowserWindow

app.whenReady().then(() => {
  win = new BrowserWindow({
    width: 1100, height: 720,
    minWidth: 800, minHeight: 540,
    backgroundColor: '#1b1b1f',
    webPreferences: { preload: 'src/preload/index.js', contextIsolation: true, nodeIntegration: false },
  })

  registerIpcHandlers()

  if (process.env.NODE_ENV === 'development') {
    win.loadURL('http://localhost:5173')
  } else {
    win.loadFile('dist/renderer/index.html')
  }
})
```

**关键点：**
- `contextIsolation: true` + `nodeIntegration: false` — 安全隔离
- `preload` — 注入 `contextBridge` API
- 开发环境走 Vite Dev Server，生产环境走打包文件

### 5.2 预加载脚本（src/preload/index.ts）

```typescript
import { contextBridge, ipcRenderer } from 'electron'

const api = {
  sendMessage: (prompt: string) => ipcRenderer.invoke('claude:send', { prompt }),
  cancelMessage: () => ipcRenderer.invoke('claude:cancel'),
  onAssistantDelta: (cb: (content: string) => void) => {
    const h = (_: Electron.IpcRendererEvent, d: { content: string }) => cb(d.content)
    ipcRenderer.on('assistant_delta', h)
    return () => ipcRenderer.removeListener('assistant_delta', h)
  },
  onAssistantDone: (cb: (data: { exitCode: number }) => void) => {
    const h = (_: Electron.IpcRendererEvent, d: { exitCode: number }) => cb(d)
    ipcRenderer.on('assistant_done', h)
    return () => ipcRenderer.removeListener('assistant_done', h)
  },
  onError: (cb: (data: { message: string }) => void) => {
    const h = (_: Electron.IpcRendererEvent, d: { message: string }) => cb(d)
    ipcRenderer.on('error', h)
    return () => ipcRenderer.removeListener('error', h)
  },
  getSettings: () => ipcRenderer.invoke('settings:get-all'),
  setSettings: (s: Record<string, unknown>) => ipcRenderer.invoke('settings:set', s),
  // ... 其他 API
}

contextBridge.exposeInMainWorld('electronAPI', api)
```

**关键点：**
- 所有主进程 API 通过 `ipcRenderer.invoke` 调用
- 所有事件通过 `ipcRenderer.on` 订阅，返回 unsubscribe 函数
- `contextBridge` 保证前端拿到的 `window.electronAPI` 不含 Node/Electron 敏感 API

### 5.3 IPC 处理器（src/main/ipc-handlers.ts）

```typescript
import { ipcMain, webContents } from 'electron'

export function registerIpcHandlers(): void {
  ipcMain.handle('claude:send', (_, { prompt }) => sendMessage(prompt))
  ipcMain.handle('claude:cancel', () => cancelMessage())
  ipcMain.handle('settings:get-all', () => getSettings())
  ipcMain.handle('settings:set', (_, patch) => {
    const updated = setSettings(patch)
    // 通知所有渲染进程
    webContents.getAllWebContents().forEach(w => w.send('settings:changed', updated))
    return updated
  })
  ipcMain.handle('local:test', (_, config) => {
    const active = getActiveProvider(config)
    return active ? active.provider.testConnection() : { ok: false, error: '未配置' }
  })
  ipcMain.handle('local:list-models', (_, config) => {
    const active = getActiveProvider(config)
    return active ? active.provider.listModels() : { ok: false, error: '未配置' }
  })
}
```

**关键点：**
- `ipcMain.handle` — 注册可调用的处理函数
- `webContents.getAllWebContents().forEach(...send...)` — 向所有窗口广播设置变更

### 5.4 Claude 服务（src/main/claude-service.ts）

三层路由优先级：

```
用户发送消息
  ↓
1. 本地模型（Ollama / LM Studio）— settings.localProvider.enabled
  ↓
2. MinMax API — envConfig 中的 ANTHROPIC_BASE_URL / ANTHROPIC_AUTH_TOKEN
  ↓
3. CLI Fallback — spawn claude --print
```

```typescript
export function sendMessage(prompt: string): void {
  const settings = getSettings()

  if (settings.localProvider?.enabled) {
    sendViaLocalProvider(prompt, settings)
    return
  }

  const env = parseEnvConfig(settings.envConfig)
  if (env['ANTHROPIC_BASE_URL'] && env['ANTHROPIC_AUTH_TOKEN']) {
    sendViaMinMax(prompt, settings, env['ANTHROPIC_BASE_URL'], env['ANTHROPIC_AUTH_TOKEN'])
  } else {
    sendViaCli(prompt, settings)
  }
}
```

**CLI 模式：** `spawn` 启动 `claude --print`，stdout 逐行通过 `webContents.send('assistant_delta', ...)` 推送

**MinMax API：** HTTP POST `/v1/text/chatcompletion_v2`，解析 SSE 流

### 5.5 本地模型 Provider 抽象（src/main/providers/）

#### 接口定义（types.ts）

```typescript
export interface LocalProvider {
  readonly id: LocalProviderId
  readonly name: string
  testConnection(): Promise<ProviderConnectionResult>
  listModels(): Promise<ProviderConnectionResult>
  streamChat(
    messages: ChatMessage[],
    model: string,
    onChunk: (chunk: StreamChunk) => void,
    onDone: () => void,
    onError: (err: string) => void,
  ): () => void  // 返回取消函数
  normalizeError(raw: string, statusCode?: number): string
}
```

#### Ollama 实现（ollama.ts）

- 连接测试：`GET /api/tags` → HTTP 200 即在线
- 模型列表：解析 `/api/tags` 返回的 `models[].name`，取 `: ` 前的模型名
- 流式聊天：`POST /api/chat` + `stream: true`，SSE 格式为**逐行 JSON**（每行一个完整 JSON 对象）
- 友好错误：ECONNREFUSED → "Ollama 服务未启动" 等

```typescript
// SSE 解析（Ollama — JSON per line）
for (const line of lines) {
  const parsed = JSON.parse(line)
  const content: string = parsed.message?.content ?? ''
  if (content) onChunk({ content, done: false })
  if (parsed.done) onChunk({ content: '', done: true })
}
```

#### LM Studio 实现（lmstudio.ts）

- 连接测试：`GET /v1/models`（自动处理 base URL 是否带 `/v1` 前缀）
- 模型列表：解析 `/v1/models` 返回的 `data[].id`
- 流式聊天：`POST /v1/chat/completions` + `stream: true`，SSE 格式为 **`data: ` 前缀**

```typescript
// SSE 解析（OpenAI 兼容 — data: 前缀）
for (const line of lines) {
  if (!line.startsWith('data: ')) continue
  const data = line.slice(6).trim()
  if (data === '[DONE]' || !data) continue
  const parsed = JSON.parse(data)
  const content: string = parsed.choices?.[0]?.delta?.content ?? ''
  if (content) onChunk({ content, done: false })
}
```

#### 工厂注册（index.ts）

```typescript
function createProvider(config: LocalProviderConfig): LocalProvider | null {
  switch (config.id) {
    case 'ollama':    return new OllamaProvider(config)
    case 'lmstudio':  return new LMStudioProvider(config)
    default:          return null
  }
}

export function getActiveProvider(localConfig: LocalProviderConfig) {
  if (!localConfig.enabled) return null
  const provider = createProvider(localConfig)
  return provider ? { provider, config: localConfig } : null
}
```

### 5.6 设置存储（src/main/settings-store.ts）

```typescript
import Store from 'electron-store'

interface Settings {
  claudeCliPath: string
  apiKey: string
  model: string
  systemPrompt: string
  theme: 'dark' | 'light'
  fontSize: number
  streamSpeed: 'fast' | 'normal'
  envConfig: string
  localProvider: LocalProviderConfig  // 新增
}

const store = new Store<Settings>({ name: 'settings' })

export function getSettings(): Settings {
  return store.store
}
```

### 5.7 渲染进程状态管理（src/renderer/store/appStore.ts）

```typescript
import { create } from 'zustand'

export const useStore = create<AppStore>((set, get) => ({
  // 对话
  conversations: [],
  activeId: null,
  appendMessage: (convId, msg) => set(s => ({
    conversations: s.conversations.map(c =>
      c.id === convId ? { ...c, messages: [...c.messages, msg], updatedAt: Date.now() } : c
    )
  })),

  // 流式输出
  isStreaming: false,
  currentContent: '',
  setCurrentContent: (c) => set({ currentContent: c }),
  clearCurrentContent: () => set({ currentContent: '' }),
  updateLastMessage: (convId, content) => { /* 原地更新最后一条消息 */ },
  commitStreamingMessage: (convId, content) => { /* 提交最终内容 */ },

  // 设置
  settings: DEFAULT_SETTINGS,
  updateSettings: (patch) => set(s => ({ settings: { ...s.settings, ...patch } })),
  settingsOpen: false,
  setSettingsOpen: (v) => set({ settingsOpen: v }),

  // 本地模型状态
  localConnectionStatus: 'unknown',
  setLocalConnectionStatus: (v) => set({ localConnectionStatus: v }),
}))
```

### 5.8 IPC 事件订阅（src/renderer/App.tsx）

```typescript
useEffect(() => {
  const unsubDelta = window.electronAPI.onAssistantDelta((content) => {
    useStore.getState().setCurrentContent(
      useStore.getState().currentContent + content
    )
  })

  const unsubDone = window.electronAPI.onAssistantDone(() => {
    const { currentContent, activeId, isStreaming } = useStore.getState()
    if (activeId && isStreaming && currentContent) {
      useStore.getState().commitStreamingMessage(activeId, currentContent)
      window.electronAPI.saveConversations(useStore.getState().conversations)
    }
    useStore.getState().setStreaming(false)
    useStore.getState().clearCurrentContent()
  })

  return () => { unsubDelta(); unsubDone() }
}, [])
```

**关键点：** 使用 `useStore.getState()` 而非 `useStore(state => ...)` 避免闭包陈旧问题

### 5.9 暗色主题（src/renderer/index.css）

```css
@theme {
  --color-canvas: #1b1b1f;
  --color-surface: #222228;
  --color-surface-raised: #28282f;
  --color-border: #32323a;
  --color-text-primary: #d0d0d8;
  --color-accent: #3b82f6;
  --color-user-bg: #2563eb;
}
```

## 六、打包发布

```bash
npm run dist
```

输出：`release/Claude Desktop-1.0.0-arm64.dmg`（约 97MB）

打包配置（electron-builder.json）：

```json
{
  "appId": "com.claude.desktop",
  "productName": "Claude Desktop",
  "mac": {
    "target": ["dmg"],
    "category": "public.app-category.productivity"
  },
  "files": ["out/**/*", "dist/**/*", "resources/**/*"]
}
```

## 七、开发调试

```bash
npm run dev      # 启动 Vite Dev Server + Electron
npm run build    # 仅构建（不打包）
npm run dist     # 构建 + 打包 .dmg
```

## 八、常见问题排查

### 1. 渲染进程报 `Cannot read properties of undefined`

通常原因：`ipcRenderer.invoke` 返回了 `undefined`（处理函数没有 return）。确保所有 `ipcMain.handle` 都有返回值。

### 2. 流式输出卡顿或丢失

检查 `res.on('data')` 缓冲区分割逻辑，确保完整行才解析：

```typescript
buf += chunk.toString()
const lines = buf.split('\n')
buf = lines.pop() ?? ''  // 保留不完整行
```

### 3. 本地模型连接成功但获取不到模型

LM Studio 的 base URL 如果不带 `/v1`，需要自动拼接。确保 `resolve()` 方法正确处理两种情况：
- `http://127.0.0.1:1234` → `/v1/models`
- `http://127.0.0.1:1234/v1` → `/v1/models`

### 4. MinMax API 404

MinMax 不支持 Anthropic 的 `/v1/messages` 格式，需要使用 `/v1/text/chatcompletion_v2` 接口。

### 5. React Hooks 规则报错

确保所有 `useState` / `useCallback` / `useEffect` 在组件顶层声明，**在任何 `if return` 之前**。
