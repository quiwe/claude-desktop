# Claude Desktop

基于 Electron + Vite + React 的本地 AI 聊天桌面客户端，支持 macOS 和 Windows。

## 下载安装

- **macOS**: [Maoqiu Claude-1.0.1-arm64.dmg](https://github.com/quiwe/claude-desktop/releases/latest)
- **Windows**: [Maoqiu Claude Setup 1.0.1.exe](https://github.com/quiwe/claude-desktop/releases/latest)

## 功能特性

- **多后端支持** — Claude CLI / Ollama / LM Studio / MinMax API 自动路由
- **流式输出** — 实时流式响应，低延迟展示
- **本地模型** — Ollama、LM Studio 一键连接，自动发现模型
- **对话管理** — 本地持久化对话历史，侧边栏快速切换
- **技能系统** — 可配置的 Skill 插件，自动匹配用户意图
- **桌面宠物** — 可选桌面宠物插件
- **暗色主题** — macOS / Windows 风格暗色界面

## 技术栈

| 层级 | 技术 |
|------|------|
| 桌面容器 | Electron 33 |
| 前端框架 | React 19 + TypeScript 5 |
| 状态管理 | Zustand |
| 构建工具 | electron-vite + Vite 6 |
| 样式 | Tailwind CSS v4 |
| 持久化 | electron-store |
| 打包 | electron-builder |

## 快速开始

### 前置要求

- **Node.js** 18+（推荐 20 LTS）
- **npm** 9+ 或 **pnpm**

### 安装依赖

```bash
npm install
```

### 开发模式

```bash
npm run dev
```

### 构建

```bash
npm run build    # 仅构建（不打包）
npm run dist     # 构建 + 打包（macOS .dmg + Windows .exe）
```

### 打包特定平台

```bash
# 仅 macOS
npm run dist -- --mac

# 仅 Windows
npm run dist -- --win
```

## 配置

打开设置面板（macOS: `⌘,` / Windows: `Ctrl+,`）进行配置：

### Claude CLI 模式

- **CLI 路径** — 填写本机 `claude` 可执行文件路径
- 无需 API Key，直接调用本地 Claude CLI

### MinMax API 模式

- **API Key** — 填入 MinMax API Key
- 可配合代理使用

### 本地模型模式

#### Ollama

- **地址**: `http://127.0.0.1:11434`（默认）
- 点击「连接测试」验证服务可用性
- 选择模型后即可对话

#### LM Studio

- **地址**: `http://127.0.0.1:1234`（默认）
- 支持 OpenAI 兼容接口
- 自动发现可用模型

### 其他设置

| 设置项 | 说明 |
|--------|------|
| 系统提示词 | 自定义 AI 默认行为 |
| 字体大小 | 消息区域文字大小 |
| 主题 | 暗色（默认）/ 亮色 |

## 项目结构

```
claude-desktop/
├── src/
│   ├── main/                    # Electron 主进程
│   │   ├── index.ts             # 应用入口、窗口创建
│   │   ├── ipc-handlers.ts       # IPC 通道注册
│   │   ├── claude-service.ts    # AI 后端路由
│   │   ├── settings-store.ts    # electron-store 设置存储
│   │   ├── conversation-store.ts # 对话历史持久化
│   │   ├── providers/            # 本地模型 Provider 抽象层
│   │   │   ├── types.ts          # Provider 接口定义
│   │   │   ├── ollama.ts         # Ollama 实现
│   │   │   └── lmstudio.ts       # LM Studio 实现
│   │   └── skills/              # 技能系统
│   ├── preload/                  # 预加载脚本（contextBridge 安全桥接）
│   │   └── index.ts
│   └── renderer/                 # React UI
│       ├── App.tsx              # 根组件 + IPC 事件订阅
│       ├── store/appStore.ts     # Zustand 状态管理
│       └── components/
│           ├── ChatPane.tsx     # 聊天界面（流式输出）
│           ├── Sidebar.tsx      # 侧边栏（对话列表）
│           ├── SettingsModal.tsx # 设置弹窗
│           └── Pet.tsx          # 桌面宠物
├── skills/                        # 技能插件定义
├── workspace/                    # AI 工作区上下文模板
├── resources/                    # 应用图标等资源
│   └── AppIcon.icns / .ico / .png
└── release/                      # 打包输出目录
```

## AI 后端路由优先级

```
用户发送消息
  │
  ├─ 1. 本地模型（Ollama / LM Studio）— 设置中启用后优先
  │
  ├─ 2. MinMax API — 配置了 API Key 和代理
  │
  └─ 3. Claude CLI Fallback —  spawn claude --print
```

## 技能系统

`skills/` 目录下每个子目录为一个技能插件：

```
skills/
├── default/      # 默认技能
├── coding/      # 编程技能
├── frontend/    # 前端技能
├── pdf/         # PDF 技能
├── writing/     # 写作技能
└── ...
```

技能包含：
- `SKILL.md` — 技能描述和指令
- `config.json` — 触发关键词、权限配置

## 环境变量（可选）

通过设置面板的「环境配置」字段注入：

```
ANTHROPIC_BASE_URL=https://api.minimax.chat
ANTHROPIC_AUTH_TOKEN=your_token_here
```

## 常见问题

### macOS 提示「无法打开」

首次运行需要在「系统设置 → 隐私与安全性」中允许。

### Windows 杀毒软件拦截

签名不完整导致，临时关闭杀毒或将程序添加白名单。

### 本地模型连接成功但无响应

检查 Ollama / LM Studio 是否正在运行，模型是否已下载加载。

### 流式输出卡顿

尝试在设置中调低字体大小或关闭桌面宠物。

## 许可证

MIT
