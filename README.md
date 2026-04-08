# Claude Desktop

基于 Electron + Vite + React 的本地 AI 聊天桌面客户端，支持 macOS。

## 功能特性

- **多后端支持** — Claude CLI / Ollama / LM Studio / MinMax API 自动路由
- **流式输出** — 实时流式响应，低延迟展示
- **本地模型** — Ollama、LM Studio 一键连接，自动发现模型
- **对话管理** — 本地持久化对话历史，侧边栏快速切换
- **技能系统** — 可配置的 Skill 插件，自动匹配用户意图
- **桌面宠物** — 可选桌面宠物插件
- **暗色主题** — macOS 风格暗色界面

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
npm run build    # 仅构建
npm run dist     # 构建并打包 .dmg
```

## 配置

打开设置面板（⌘,) 配置：

- **Claude CLI 路径** — 本地 Claude CLI 可执行文件路径
- **API Key** — MinMax 或其他兼容 API 的 Key
- **本地模型** — Ollama / LM Studio 地址和模型选择
- **系统提示词** — 自定义默认系统提示
- **主题** — 暗色/亮色

## 项目结构

```
claude-desktop/
├── src/
│   ├── main/              # Electron 主进程
│   │   ├── providers/     # 本地模型 Provider（Ollama / LM Studio）
│   │   └── skills/        # 技能系统
│   ├── preload/           # 预加载脚本（contextBridge）
│   └── renderer/          # React UI
│       └── components/    # UI 组件
├── skills/                # 技能插件定义
├── workspace/              # AI 工作区上下文模板
└── resources/             # 应用图标等资源
```

## 许可证

MIT
