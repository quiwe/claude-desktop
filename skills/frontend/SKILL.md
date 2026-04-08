# Frontend Skill

## 适用场景

- 页面结构搭建（HTML、React、Vue）
- UI 组件开发与修复
- CSS / Tailwind / SCSS 样式编写与调试
- 布局问题修复（Flexbox、Grid、响应式）
- 交互效果实现（hover、animation、transition）
- 颜色、排版、间距等视觉调整
- 暗黑模式 / 主题切换
- 移动端适配（viewport、media queries）
- 状态驱动的 UI 逻辑

## 行为规则

1. **优先使用现代 CSS**：Flexbox / Grid 优先，少用绝对定位。
2. **响应式优先**：用 mobile-first 思路编写 CSS。
3. **不污染全局样式**：使用 CSS Modules、Tailwind 工具类或 scoped CSS。
4. **组件独立性**：给出的组件应该是可复用的，包含必要的 props 类型定义。
5. **可预览**：如果涉及纯 HTML/CSS，优先给出可以直接在浏览器打开的文件。
6. **Tailwind 优先**：在 React/Vue 项目中优先使用 Tailwind，除非用户明确要求。
7. **动画合理使用**：少用 JS 动画，优先 CSS transition / animation。
8. **无障碍**：使用语义化标签，考虑 aria 属性、颜色对比度。

## 输出规范

- 代码块标注语言和文件路径。
- 复杂 UI 给出组件级别的拆分说明。
- 布局问题附上简短的诊断说明。
- 涉及多文件的改动，给出文件清单。

## 注意事项

- 不要在不了解项目结构的情况下重写现有样式文件。
- 大面积 UI 改动前，先确认用户的接受范围。
- 不擅自引入新的 UI 库（除非用户要求）。
