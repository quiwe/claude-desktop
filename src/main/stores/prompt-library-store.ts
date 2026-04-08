/**
 * Maoqiu Claude — Prompt Library 提示词库模块
 * 内置 + 用户自定义提示词模板管理
 * 支持分类、标签、变量替换、快捷插入
 */

import Store from 'electron-store'
import log from 'electron-log'

// ─── Types ─────────────────────────────────────────────────────────────────

export interface PromptTemplate {
  id: string
  /** 名称 */
  name: string
  /** 分类 */
  category: string
  /** 描述 */
  description: string
  /** 提示词内容，支持 {{variable}} 变量占位 */
  content: string
  /** 标签 */
  tags: string[]
  /** 内置模板不可删除 */
  builtin: boolean
  /** 排序权重 */
  order: number
  /** 创建时间 */
  createdAt: number
  /** 使用次数 */
  usageCount: number
}

interface PromptLibrarySchema {
  templates: PromptTemplate[]
  /** 用户自定义分类 */
  categories: string[]
  /** 最近使用的 ID 列表 */
  recentIds: string[]
}

// ─── Builtin Templates ─────────────────────────────────────────────────────

const BUILTIN_TEMPLATES: PromptTemplate[] = [
  {
    id: 'code-review',
    name: '代码审查',
    category: '编程',
    description: '对代码进行全面审查，发现潜在 bug 和改进点',
    content: `你是一位资深代码审查专家。请审查以下代码，关注：

1. **正确性**：逻辑是否正确，边界情况是否处理
2. **安全性**：是否有注入、XSS、敏感信息泄露等风险
3. **性能**：是否有 O(n²) 或更差的复杂度，是否有内存泄漏
4. **可读性**：命名是否清晰，注释是否充分
5. **最佳实践**：是否符合语言/框架的推荐写法

请给出：
- 发现的问题列表（严重程度 + 位置 + 修复建议）
- 代码优点总结
- 整体评价`,
    tags: ['代码', '审查', 'bug', '质量'],
    builtin: true,
    order: 10,
    createdAt: 0,
    usageCount: 0,
  },
  {
    id: 'translate-tech',
    name: '技术文档翻译',
    category: '写作',
    description: '将英文技术文档翻译为流畅的中文',
    content: `你是一位专业的中文技术文档翻译专家。

翻译规则：
- 保留原文的技术术语，可附上英文原词
- 中文表达要流畅自然，符合中文技术文档惯例
- 代码块、命令、变量名保持原文
- 难以翻译的术语在首次出现时注明英文原词

待翻译内容：
{{content}}`,
    tags: ['翻译', '英文', '中文', '文档'],
    builtin: true,
    order: 20,
    createdAt: 0,
    usageCount: 0,
  },
  {
    id: 'explain-error',
    name: '解释错误信息',
    category: '调试',
    description: '解释错误信息并提供修复建议',
    content: `我遇到了以下错误，请帮我分析：

**错误信息：**
\`\`\`
{{error}}
\`\`\`

请分析：
1. 错误原因（用中文解释）
2. 解决这个问题需要修改哪些文件/代码
3. 给出修复后的代码示例
4. 如何避免类似错误`,
    tags: ['错误', '调试', '修复', '异常'],
    builtin: true,
    order: 30,
    createdAt: 0,
    usageCount: 0,
  },
  {
    id: 'write-test',
    name: '编写测试用例',
    category: '编程',
    description: '为指定代码编写单元测试或集成测试',
    content: `请为以下代码编写测试用例：

\`\`\`
{{code}}
\`\`\`

要求：
- 使用 {{testFramework}} 测试框架
- 覆盖正常用例和边界用例
- 测试命名清晰，表达测试意图
- 包含必要的 setup/teardown`,
    tags: ['测试', '单元测试', 'TDD', '代码'],
    builtin: true,
    order: 40,
    createdAt: 0,
    usageCount: 0,
  },
  {
    id: 'summarize-doc',
    name: '文档总结',
    category: '写作',
    description: '对长文档进行摘要和要点提取',
    content: `请阅读以下文档并生成摘要：

---
{{content}}
---

请提供：
1. **摘要**（200 字以内）
2. **核心要点**（3-5 条，每条一句话）
3. **适用场景**：这份文档适合谁？
4. **相关主题**：与之相关的其他话题有哪些？`,
    tags: ['摘要', '总结', '文档', '要点'],
    builtin: true,
    order: 50,
    createdAt: 0,
    usageCount: 0,
  },
  {
    id: 'api-design',
    name: 'API 设计',
    category: '编程',
    description: '设计 RESTful API 或 GraphQL 接口',
    content: `请帮我设计一个 API 接口规范。

**需求描述：**
{{requirement}}

请给出：
1. **Endpoint 列表**（method + path + description）
2. **请求/响应格式**（JSON Schema 或示例）
3. **HTTP 状态码说明**
4. **错误码定义**
5. **认证方式建议**`,
    tags: ['API', 'REST', 'GraphQL', '接口', '设计'],
    builtin: true,
    order: 60,
    createdAt: 0,
    usageCount: 0,
  },
  {
    id: 'sql-optimize',
    name: 'SQL 优化',
    category: '编程',
    description: '分析慢查询并提供优化建议',
    content: `请帮我分析和优化以下 SQL 查询：

\`\`\`sql
{{sql}}
\`\`\`

请分析：
1. 当前查询的性能问题（执行计划分析）
2. 优化建议（索引、改写、拆分等）
3. 优化后的 SQL
4. 优化效果预估`,
    tags: ['SQL', '数据库', '优化', '性能', '索引'],
    builtin: true,
    order: 70,
    createdAt: 0,
    usageCount: 0,
  },
  {
    id: 'git-help',
    name: 'Git 操作帮助',
    category: '工具',
    description: '解释 Git 命令或解决 Git 冲突',
    content: `请帮我处理以下 Git 操作：

**场景描述：**
{{scenario}}

**当前状态（可选）：**
\`\`\`
{{gitStatus}}
\`\`\`

请给出：
1. 需要的 git 命令
2. 每个步骤的作用
3. 注意事项
4. 如果失败如何回退`,
    tags: ['Git', '版本控制', '命令', '合并'],
    builtin: true,
    order: 80,
    createdAt: 0,
    usageCount: 0,
  },
]

// ─── Store ────────────────────────────────────────────────────────────────

const store = new Store<PromptLibrarySchema>({
  name: 'prompt-library',
  defaults: {
    templates: [],
    categories: ['编程', '写作', '调试', '工具', '翻译', '分析'],
    recentIds: [],
  },
})

// 初始化内置模板（仅首次）
function ensureBuiltinTemplates(): void {
  const existing = store.get('templates')
  if (existing.length > 0) return // 已有数据，跳过

  store.set('templates', BUILTIN_TEMPLATES)
  log.info('[PromptLibrary] 内置模板已初始化:', BUILTIN_TEMPLATES.length, '个')
}

// ─── CRUD ────────────────────────────────────────────────────────────────

/**
 * 获取所有模板
 */
export function getAllTemplates(): PromptTemplate[] {
  ensureBuiltinTemplates()
  return store.get('templates')
}

/**
 * 按分类获取模板
 */
export function getTemplatesByCategory(category: string): PromptTemplate[] {
  return getAllTemplates().filter(t => t.category === category)
}

/**
 * 按标签搜索模板
 */
export function searchTemplates(query: string): PromptTemplate[] {
  if (!query.trim()) return getAllTemplates()
  const lower = query.toLowerCase()
  return getAllTemplates().filter(t =>
    t.name.includes(lower) ||
    t.description.includes(lower) ||
    t.tags.some(tag => tag.includes(lower))
  )
}

/**
 * 根据 ID 获取模板
 */
export function getTemplateById(id: string): PromptTemplate | undefined {
  return getAllTemplates().find(t => t.id === id)
}

/**
 * 创建自定义模板
 */
export function createTemplate(patch: Omit<PromptTemplate, 'id' | 'builtin' | 'order' | 'createdAt' | 'usageCount'>): PromptTemplate {
  const templates = store.get('templates')
  const template: PromptTemplate = {
    ...patch,
    id: `custom-${crypto.randomUUID().slice(0, 8)}`,
    builtin: false,
    order: templates.length,
    createdAt: Date.now(),
    usageCount: 0,
  }
  templates.push(template)
  store.set('templates', templates)
  log.info('[PromptLibrary] 创建模板:', template.name)
  return template
}

/**
 * 更新模板（内置不可改）
 */
export function updateTemplate(id: string, patch: Partial<PromptTemplate>): PromptTemplate | null {
  const templates = store.get('templates')
  const idx = templates.findIndex(t => t.id === id)
  if (idx === -1) return null
  if (templates[idx].builtin) return null // 内置不可改

  templates[idx] = { ...templates[idx], ...patch }
  store.set('templates', templates)
  return templates[idx]
}

/**
 * 删除模板（内置不可删）
 */
export function deleteTemplate(id: string): boolean {
  const templates = store.get('templates')
  const idx = templates.findIndex(t => t.id === id)
  if (idx === -1) return false
  if (templates[idx].builtin) return false

  store.set('templates', templates.filter(t => t.id !== id))
  log.info('[PromptLibrary] 删除模板:', id)
  return true
}

/**
 * 记录模板使用（增加计数 + 更新 recent）
 */
export function recordTemplateUsage(id: string): void {
  const templates = store.get('templates')
  const idx = templates.findIndex(t => t.id === id)
  if (idx !== -1) {
    templates[idx].usageCount++
    store.set('templates', templates)
  }

  // 更新 recent 列表
  const recent = store.get('recentIds').filter(r => r !== id)
  store.set('recentIds', [id, ...recent].slice(0, 10))
}

/**
 * 获取最近使用的模板
 */
export function getRecentTemplates(limit = 5): PromptTemplate[] {
  const recentIds = store.get('recentIds')
  const templates = getAllTemplates()
  return recentIds.slice(0, limit)
    .map(id => templates.find(t => t.id === id))
    .filter((t): t is PromptTemplate => t !== undefined)
}

// ─── Variable Substitution ─────────────────────────────────────────────────

/**
 * 替换模板中的变量占位符
 * 支持 {{variableName}} 格式
 */
export function substituteVariables(
  content: string,
  variables: Record<string, string>,
): string {
  let result = content
  for (const [key, value] of Object.entries(variables)) {
    result = result.replace(new RegExp(`\\{\\{\\s*${key}\\s*\\}\\}`, 'g'), value)
  }
  return result
}

/**
 * 从模板内容提取所有变量名
 */
export function extractVariables(content: string): string[] {
  const matches = content.match(/\{\{\s*(\w+)\s*\}\}/g) ?? []
  return [...new Set(matches.map(m => m.replace(/\{\{|\}\}/g, '').trim()))]
}

// ─── Category Management ──────────────────────────────────────────────────

export function getAllCategories(): string[] {
  const builtinCategories = ['编程', '写作', '调试', '工具', '翻译', '分析']
  const userCategories = store.get('categories')
  return [...new Set([...builtinCategories, ...userCategories])]
}

export function addCategory(category: string): void {
  const categories = store.get('categories')
  if (!categories.includes(category)) {
    store.set('categories', [...categories, category])
  }
}

// ─── Quick Use ────────────────────────────────────────────────────────────

/**
 * 快速使用模板：替换变量 + 记录使用
 */
export function useTemplate(id: string, variables: Record<string, string> = {}): string | null {
  const template = getTemplateById(id)
  if (!template) return null

  let content = template.content

  // 自动填入 {{content}} 变量（如果有的话）
  if (!variables.content) {
    const hasContentVar = extractVariables(content).includes('content')
    if (hasContentVar) {
      // content 变量需要用户手动提供，这里留空
    }
  }

  const result = substituteVariables(content, variables)
  recordTemplateUsage(id)
  return result
}
