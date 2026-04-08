/**
 * Maoqiu Claude — Prompt Library Panel
 *
 * Full-featured sidebar panel for browsing, searching, and inserting
 * prompt templates. Integrates with the existing IPC prompt library
 * (src/main/stores/prompt-library-store.ts).
 *
 * Features:
 * - Category tabs with counts
 * - Full-text search
 * - Template cards with description, tags, usage count
 * - Variable extraction: {{variable}} placeholders highlighted
 * - Variable filling modal
 * - Create / Edit / Delete custom templates
 * - "Recently used" section at top
 * - Smooth slide-in animation
 *
 * Usage:
 * ```tsx
 * // In App.tsx or ChatPane, add:
 * const [promptPanelOpen, setPromptPanelOpen] = useState(false)
 *
 * {promptPanelOpen && (
 *   <PromptLibraryPanel
 *     onClose={() => setPromptPanelOpen(false)}
 *     onInsert={(text) => setInput(text)}
 *   />
 * )}
 *
 * // Button to open:
 * <button onClick={() => setPromptPanelOpen(true)>提示词库</button>
 * ```
 */

import { useState, useEffect, useCallback, useRef } from 'react'
import type { PromptTemplate } from '../types'

// ─── Helpers ────────────────────────────────────────────────────────────────

function highlightVariables(content: string): Array<{ type: 'text'; value: string } | { type: 'var'; value: string }> {
  const parts: Array<{ type: 'text'; value: string } | { type: 'var'; value: string }> = []
  const regex = /\{\{([^}]+)\}\}/g
  let last = 0
  let m: RegExpExecArray | null
  while ((m = regex.exec(content)) !== null) {
    if (m.index > last) parts.push({ type: 'text', value: content.slice(last, m.index) })
    parts.push({ type: 'var', value: m[1] })
    last = m.index + m[0].length
  }
  if (last < content.length) parts.push({ type: 'text', value: content.slice(last) })
  return parts
}

function extractVariables(content: string): string[] {
  const matches = content.match(/\{\{([^}]+)\}\}/g) ?? []
  return [...new Set(matches.map(m => m.slice(2, -2).trim()))]
}

// ─── Variable fill modal ──────────────────────────────────────────────────

interface VarModalProps {
  template: PromptTemplate
  onFill: (content: string) => void
  onCancel: () => void
}

function VariableFillModal({ template, onFill, onCancel }: VarModalProps) {
  const vars = extractVariables(template.content)
  const [values, setValues] = useState<Record<string, string>>(
    Object.fromEntries(vars.map(v => [v, ''])),
  )
  const firstRef = useRef<HTMLInputElement>(null)

  useEffect(() => { firstRef.current?.focus() }, [])

  const preview = vars.reduce((acc, v) => {
    const val = values[v] ?? ''
    return acc.replace(new RegExp(`\\{\\{${v}\\}\\}`, 'g'), val || `{{${v}}}`)
  }, template.content)

  const allFilled = vars.every(v => values[v].trim())

  return (
    <div
      style={{
        position: 'fixed', inset: 0, zIndex: 300,
        background: 'rgba(0,0,0,0.65)', backdropFilter: 'blur(6px)',
        display: 'flex', alignItems: 'center', justifyContent: 'center',
      }}
      onClick={(e) => { if (e.target === e.currentTarget) onCancel() }}
    >
      <div style={{
        width: '100%', maxWidth: 560,
        background: 'var(--color-surface)',
        border: '1px solid var(--color-border)',
        borderRadius: 'var(--radius-lg)',
        boxShadow: '0 24px 64px rgba(0,0,0,0.6)',
        maxHeight: '85vh', display: 'flex', flexDirection: 'column',
        animation: 'modalPop 150ms ease-out',
      }}>
        {/* Header */}
        <div style={{
          padding: '16px 20px',
          borderBottom: '1px solid var(--color-border-subtle)',
          display: 'flex', alignItems: 'center', justifyContent: 'space-between',
          flexShrink: 0,
        }}>
          <div>
            <div style={{ fontSize: 13.5, fontWeight: 600, color: 'var(--color-text-primary)' }}>
              填充变量
            </div>
            <div style={{ fontSize: 11.5, color: 'var(--color-text-tertiary)', marginTop: 2 }}>
              {template.name}
            </div>
          </div>
          <button onClick={onCancel}
            style={{ width: 28, height: 28, borderRadius: 6, display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--color-text-tertiary)', transition: 'all 120ms' }}
            onMouseEnter={e => { e.currentTarget.style.background = 'var(--color-surface-raised)'; e.currentTarget.style.color = 'var(--color-text-primary)' }}
            onMouseLeave={e => { e.currentTarget.style.background = 'transparent'; e.currentTarget.style.color = 'var(--color-text-tertiary)' }}
          >
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2">
              <line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/>
            </svg>
          </button>
        </div>

        {/* Variable inputs */}
        <div style={{ overflowY: 'auto', flex: 1, padding: '16px 20px', display: 'flex', flexDirection: 'column', gap: 14 }}>
          {vars.length === 0 && (
            <p style={{ fontSize: 13, color: 'var(--color-text-tertiary)', fontStyle: 'italic' }}>此模板不含变量</p>
          )}
          {vars.map((v) => (
            <div key={v} style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
              <label style={{ fontSize: 12, fontWeight: 600, color: 'var(--color-text-secondary)', letterSpacing: '-0.05px' }}>
                {v}
              </label>
              <input
                ref={vars.indexOf(v) === 0 ? firstRef : undefined}
                value={values[v]}
                onChange={(e) => setValues(prev => ({ ...prev, [v]: e.target.value }))}
                onKeyDown={onKeyDown}
                placeholder={`输入 ${v}…`}
                style={{
                  width: '100%', padding: '8px 12px',
                  background: 'var(--color-surface-raised)',
                  border: '1px solid var(--color-border)',
                  borderRadius: 'var(--radius-sm)',
                  color: 'var(--color-text-primary)',
                  fontSize: 13, fontFamily: 'var(--font-ui)',
                  outline: 'none', transition: 'border-color 150ms',
                }}
                onFocus={e => (e.currentTarget.style.borderColor = 'var(--color-accent)')}
                onBlur={e => (e.currentTarget.style.borderColor = 'var(--color-border)')}
              />
            </div>
          ))}

          {/* Preview */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: 5, marginTop: 4 }}>
            <label style={{ fontSize: 12, fontWeight: 600, color: 'var(--color-text-secondary)' }}>预览</label>
            <div style={{
              background: 'var(--color-canvas)',
              border: '1px solid var(--color-border-subtle)',
              borderRadius: 'var(--radius-sm)',
              padding: '10px 12px',
              fontSize: 12, lineHeight: 1.6,
              color: 'var(--color-text-secondary)',
              maxHeight: 160, overflowY: 'auto',
              whiteSpace: 'pre-wrap',
              wordBreak: 'break-word',
              fontFamily: 'var(--font-mono)',
            }}>
              {preview || <span style={{ color: 'var(--color-text-tertiary)', fontStyle: 'italic' }}>（预览区域）</span>}
            </div>
          </div>
        </div>

        {/* Footer */}
        <div style={{
          padding: '12px 20px',
          borderTop: '1px solid var(--color-border-subtle)',
          display: 'flex', justifyContent: 'flex-end', gap: 8, flexShrink: 0,
        }}>
          <button onClick={onCancel}
            style={{ padding: '7px 16px', borderRadius: 'var(--radius-sm)', fontSize: 13, color: 'var(--color-text-secondary)', background: 'transparent', border: '1px solid var(--color-border)', cursor: 'pointer', transition: 'all 120ms' }}
            onMouseEnter={e => { e.currentTarget.style.background = 'var(--color-surface-raised)'; e.currentTarget.style.color = 'var(--color-text-primary)' }}
            onMouseLeave={e => { e.currentTarget.style.background = 'transparent'; e.currentTarget.style.color = 'var(--color-text-secondary)' }}
          >取消</button>
          <button
            onClick={() => onFill(preview)}
            disabled={vars.length > 0 && !allFilled}
            style={{
              padding: '7px 18px', borderRadius: 'var(--radius-sm)', fontSize: 13,
              fontWeight: 500, cursor: allFilled || vars.length === 0 ? 'pointer' : 'not-allowed',
              background: allFilled || vars.length === 0 ? 'var(--color-accent)' : 'var(--color-surface-raised)',
              border: 'none', color: allFilled || vars.length === 0 ? '#fff' : 'var(--color-text-tertiary)',
              opacity: allFilled || vars.length === 0 ? 1 : 0.5,
              transition: 'all 150ms',
            }}
          >
            使用模板
          </button>
        </div>
      </div>
      <style>{`
        @keyframes modalPop { from { transform: scale(0.96); opacity: 0; } to { transform: none; opacity: 1; } }
      `}</style>
    </div>
  )
}

// ─── Create/Edit template modal ───────────────────────────────────────────

interface TemplateFormModalProps {
  initial?: Partial<PromptTemplate>
  onSave: (data: Omit<PromptTemplate, 'id' | 'builtin' | 'order' | 'createdAt' | 'usageCount'>) => void
  onCancel: () => void
}

function TemplateFormModal({ initial, onSave, onCancel }: TemplateFormModalProps) {
  const [name, setName] = useState(initial?.name ?? '')
  const [category, setCategory] = useState(initial?.category ?? '')
  const [description, setDescription] = useState(initial?.description ?? '')
  const [content, setContent] = useState(initial?.content ?? '')
  const [tags, setTags] = useState<string[]>(initial?.tags ?? [])
  const [tagInput, setTagInput] = useState('')
  const [saving, setSaving] = useState(false)
  const nameRef = useRef<HTMLInputElement>(null)

  useEffect(() => { nameRef.current?.focus() }, [])

  const vars = extractVariables(content)

  const addTag = () => {
    const t = tagInput.trim()
    if (t && !tags.includes(t)) {
      setTags(prev => [...prev, t])
    }
    setTagInput('')
  }

  const removeTag = (t: string) => setTags(prev => prev.filter(x => x !== t))

  const handleSave = () => {
    if (!name.trim() || !content.trim()) return
    setSaving(true)
    onSave({
      name: name.trim(),
      category: category.trim() || '我的模板',
      description: description.trim(),
      content: content.trim(),
      tags,
    })
    // onSave should call setSaving(false) via setEditModalTemplate/setShowCreateModal(false)
    // We reset saving here as a fallback in case onSave doesn't trigger the parent to close
    setTimeout(() => setSaving(false), 3000)
  }

  const preview = vars.reduce((acc, v) => acc.replace(new RegExp(`\\{\\{${v}\\}\\}`, 'g'), `<var>${v}</var>`), content)

  return (
    <div
      style={{
        position: 'fixed', inset: 0, zIndex: 300,
        background: 'rgba(0,0,0,0.65)', backdropFilter: 'blur(6px)',
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        overflowY: 'auto', padding: '24px 16px',
      }}
      onClick={(e) => { if (e.target === e.currentTarget) onCancel() }}
    >
      <div style={{
        width: '100%', maxWidth: 600,
        background: 'var(--color-surface)',
        border: '1px solid var(--color-border)',
        borderRadius: 'var(--radius-lg)',
        boxShadow: '0 24px 64px rgba(0,0,0,0.6)',
        maxHeight: '90vh', display: 'flex', flexDirection: 'column',
        animation: 'modalPop 150ms ease-out',
      }}>
        {/* Header */}
        <div style={{
          padding: '16px 20px', borderBottom: '1px solid var(--color-border-subtle)',
          display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexShrink: 0,
        }}>
          <span style={{ fontSize: 14, fontWeight: 600, color: 'var(--color-text-primary)' }}>
            {initial?.name ? '编辑模板' : '新建模板'}
          </span>
          <button onClick={onCancel}
            style={{ width: 28, height: 28, borderRadius: 6, display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--color-text-tertiary)', transition: 'all 120ms' }}
            onMouseEnter={e => { e.currentTarget.style.background = 'var(--color-surface-raised)'; e.currentTarget.style.color = 'var(--color-text-primary)' }}
            onMouseLeave={e => { e.currentTarget.style.background = 'transparent'; e.currentTarget.style.color = 'var(--color-text-tertiary)' }}
          >
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2">
              <line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/>
            </svg>
          </button>
        </div>

        {/* Form */}
        <div style={{ overflowY: 'auto', flex: 1, padding: '16px 20px', display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
              <label style={{ fontSize: 12, fontWeight: 600, color: 'var(--color-text-secondary)' }}>名称 *</label>
              <input ref={nameRef} value={name} onChange={e => setName(e.target.value)} placeholder="如：代码审查"
                style={{ inputStyle: true, padding: '8px 10px', background: 'var(--color-surface-raised)', border: '1px solid var(--color-border)', borderRadius: 'var(--radius-sm)', color: 'var(--color-text-primary)', fontSize: 13, outline: 'none', fontFamily: 'var(--font-ui)' }}
                onFocus={e => (e.currentTarget.style.borderColor = 'var(--color-accent)')}
                onBlur={e => (e.currentTarget.style.borderColor = 'var(--color-border)')}
              />
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
              <label style={{ fontSize: 12, fontWeight: 600, color: 'var(--color-text-secondary)' }}>分类</label>
              <input value={category} onChange={e => setCategory(e.target.value)} placeholder="如：开发 / 写作"
                style={{ padding: '8px 10px', background: 'var(--color-surface-raised)', border: '1px solid var(--color-border)', borderRadius: 'var(--radius-sm)', color: 'var(--color-text-primary)', fontSize: 13, outline: 'none', fontFamily: 'var(--font-ui)' }}
                onFocus={e => (e.currentTarget.style.borderColor = 'var(--color-accent)')}
                onBlur={e => (e.currentTarget.style.borderColor = 'var(--color-border)')}
              />
            </div>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
            <label style={{ fontSize: 12, fontWeight: 600, color: 'var(--color-text-secondary)' }}>描述</label>
            <input value={description} onChange={e => setDescription(e.target.value)} placeholder="简短描述此模板的用途"
              style={{ padding: '8px 10px', background: 'var(--color-surface-raised)', border: '1px solid var(--color-border)', borderRadius: 'var(--radius-sm)', color: 'var(--color-text-primary)', fontSize: 13, outline: 'none', fontFamily: 'var(--font-ui)' }}
              onFocus={e => (e.currentTarget.style.borderColor = 'var(--color-accent)')}
              onBlur={e => (e.currentTarget.style.borderColor = 'var(--color-border)')}
            />
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
            <label style={{ fontSize: 12, fontWeight: 600, color: 'var(--color-text-secondary)' }}>
              内容 *
              {vars.length > 0 && (
                <span style={{ marginLeft: 8, fontWeight: 400, color: 'var(--color-accent)', fontSize: 11 }}>
                  检测到 {vars.length} 个变量: {vars.join(', ')}
                </span>
              )}
            </label>
            <textarea value={content} onChange={e => setContent(e.target.value)} rows={8} placeholder="输入提示词模板，使用 {{变量名}} 占位变量…"
              style={{
                padding: '10px 12px', background: 'var(--color-surface-raised)',
                border: '1px solid var(--color-border)', borderRadius: 'var(--radius-sm)',
                color: 'var(--color-text-primary)', fontSize: 12.5, outline: 'none',
                fontFamily: 'var(--font-mono)', resize: 'vertical', lineHeight: 1.65,
              }}
              onFocus={e => (e.currentTarget.style.borderColor = 'var(--color-accent)')}
              onBlur={e => (e.currentTarget.style.borderColor = 'var(--color-border)')}
            />
          </div>

          {/* Tags */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
            <label style={{ fontSize: 12, fontWeight: 600, color: 'var(--color-text-secondary)' }}>标签</label>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginBottom: 6 }}>
              {tags.map(tag => (
                <span key={tag} style={{ display: 'flex', alignItems: 'center', gap: 4, padding: '2px 8px', borderRadius: 20, background: 'var(--color-accent-soft)', border: '1px solid rgba(59,130,246,0.25)', fontSize: 11, color: 'var(--color-accent)' }}>
                  {tag}
                  <button onClick={() => removeTag(tag)} style={{ color: 'inherit', opacity: 0.7, cursor: 'pointer', fontSize: 10, lineHeight: 1 }}>×</button>
                </span>
              ))}
            </div>
            <div style={{ display: 'flex', gap: 6 }}>
              <input value={tagInput} onChange={e => setTagInput(e.target.value)}
                onKeyDown={e => { if (e.key === 'Enter' || e.key === ',') { e.preventDefault(); addTag() } }}
                placeholder="输入标签后按回车"
                style={{ flex: 1, padding: '7px 10px', background: 'var(--color-surface-raised)', border: '1px solid var(--color-border)', borderRadius: 'var(--radius-sm)', color: 'var(--color-text-primary)', fontSize: 12.5, outline: 'none', fontFamily: 'var(--font-ui)' }}
                onFocus={e => (e.currentTarget.style.borderColor = 'var(--color-accent)')}
                onBlur={e => (e.currentTarget.style.borderColor = 'var(--color-border)')}
              />
              <button onClick={addTag}
                style={{ padding: '7px 14px', borderRadius: 'var(--radius-sm)', background: 'var(--color-surface-raised)', border: '1px solid var(--color-border)', color: 'var(--color-text-secondary)', fontSize: 12, cursor: 'pointer', transition: 'all 120ms', whiteSpace: 'nowrap' }}
                onMouseEnter={e => { e.currentTarget.style.borderColor = 'var(--color-accent)'; e.currentTarget.style.color = 'var(--color-accent)' }}
                onMouseLeave={e => { e.currentTarget.style.borderColor = 'var(--color-border)'; e.currentTarget.style.color = 'var(--color-text-secondary)' }}
              >添加</button>
            </div>
          </div>
        </div>

        {/* Footer */}
        <div style={{ padding: '12px 20px', borderTop: '1px solid var(--color-border-subtle)', display: 'flex', justifyContent: 'flex-end', gap: 8, flexShrink: 0 }}>
          <button onClick={onCancel}
            style={{ padding: '7px 16px', borderRadius: 'var(--radius-sm)', fontSize: 13, color: 'var(--color-text-secondary)', background: 'transparent', border: '1px solid var(--color-border)', cursor: 'pointer', transition: 'all 120ms' }}
            onMouseEnter={e => { e.currentTarget.style.background = 'var(--color-surface-raised)'; e.currentTarget.style.color = 'var(--color-text-primary)' }}
            onMouseLeave={e => { e.currentTarget.style.background = 'transparent'; e.currentTarget.style.color = 'var(--color-text-secondary)' }}
          >取消</button>
          <button
            onClick={handleSave}
            disabled={!name.trim() || !content.trim() || saving}
            style={{
              padding: '7px 18px', borderRadius: 'var(--radius-sm)', fontSize: 13, fontWeight: 500,
              cursor: name.trim() && content.trim() ? 'pointer' : 'not-allowed',
              background: name.trim() && content.trim() ? 'var(--color-accent)' : 'var(--color-surface-raised)',
              border: 'none', color: name.trim() && content.trim() ? '#fff' : 'var(--color-text-tertiary)',
              opacity: saving ? 0.6 : 1, transition: 'all 150ms',
            }}
          >
            {saving ? '保存中…' : '保存模板'}
          </button>
        </div>
      </div>
      <style>{`
        @keyframes modalPop { from { transform: scale(0.96); opacity: 0; } to { transform: none; opacity: 1; } }
        var { background: rgba(59,130,246,0.2); color: var(--color-accent); padding: 0 3px; border-radius: 3px; font-family: var(--font-mono); }
      `}</style>
    </div>
  )
}

// ─── Template card ──────────────────────────────────────────────────────────

interface TemplateCardProps {
  template: PromptTemplate
  onUse: (t: PromptTemplate) => void
  onEdit?: (t: PromptTemplate) => void
  onDelete?: (id: string) => void
}

function TemplateCard({ template, onUse, onEdit, onDelete }: TemplateCardProps) {
  const [hovered, setHovered] = useState(false)
  const vars = extractVariables(template.content)
  const parts = highlightVariables(template.content)

  return (
    <div
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      style={{
        padding: '11px 13px',
        borderRadius: 'var(--radius-md)',
        background: hovered ? 'var(--color-surface-raised)' : 'var(--color-surface)',
        border: `1px solid ${hovered ? 'var(--color-border)' : 'var(--color-border-subtle)'}`,
        cursor: 'pointer',
        transition: 'all 140ms',
        position: 'relative',
      }}
      onClick={() => onUse(template)}
    >
      {/* Header */}
      <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 8, marginBottom: 5 }}>
        <div style={{ minWidth: 0, flex: 1 }}>
          <div style={{ fontSize: 13, fontWeight: 600, color: 'var(--color-text-primary)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
            {template.name}
          </div>
          {template.description && (
            <div style={{ fontSize: 11.5, color: 'var(--color-text-tertiary)', marginTop: 2, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
              {template.description}
            </div>
          )}
        </div>

        {/* Usage count badge */}
        {template.usageCount > 0 && (
          <span style={{
            fontSize: 9.5, fontWeight: 700, letterSpacing: '0.03em',
            padding: '1.5px 6px', borderRadius: 10, flexShrink: 0, marginTop: 1,
            background: 'var(--color-accent-soft)', color: 'var(--color-accent)',
          }}>
            {template.usageCount}
          </span>
        )}
      </div>

      {/* Category + tags */}
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4, marginBottom: 7 }}>
        <span style={{ fontSize: 10, padding: '1px 6px', borderRadius: 4, background: 'var(--color-canvas)', color: 'var(--color-text-tertiary)', border: '1px solid var(--color-border-subtle)' }}>
          {template.category}
        </span>
        {template.tags.slice(0, 3).map(tag => (
          <span key={tag} style={{ fontSize: 10, padding: '1px 6px', borderRadius: 4, background: 'var(--color-canvas)', color: 'var(--color-text-tertiary)' }}>
            {tag}
          </span>
        ))}
        {vars.length > 0 && (
          <span style={{ fontSize: 10, padding: '1px 6px', borderRadius: 4, background: 'rgba(59,130,246,0.1)', color: 'var(--color-accent)', border: '1px solid rgba(59,130,246,0.2)' }}>
            {vars.length} 个变量
          </span>
        )}
      </div>

      {/* Content preview */}
      <div style={{
        fontSize: 11.5, lineHeight: 1.5,
        color: 'var(--color-text-secondary)',
        display: 'flex', flexWrap: 'wrap', gap: 1,
        maxHeight: 48, overflow: 'hidden',
        fontFamily: 'var(--font-mono)',
      }}>
        {parts.map((part, i) =>
          part.type === 'var'
            ? <span key={i} style={{ background: 'rgba(59,130,246,0.15)', color: 'var(--color-accent)', borderRadius: 3, padding: '0 2px' }}>{`{{${part.value}}}`}</span>
            : <span key={i} style={{ whiteSpace: 'pre-wrap', wordBreak: 'break-word' }}>{part.value}</span>,
        )}
      </div>

      {/* Hover actions */}
      {hovered && (
        <div style={{
          position: 'absolute', top: 8, right: 8,
          display: 'flex', gap: 4,
        }}>
          {onEdit && (
            <button
              onClick={(e) => { e.stopPropagation(); onEdit(template) }}
              title="编辑"
              style={{ width: 22, height: 22, borderRadius: 5, display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'var(--color-surface)', border: '1px solid var(--color-border)', color: 'var(--color-text-tertiary)', cursor: 'pointer', transition: 'all 120ms' }}
              onMouseEnter={e => { e.currentTarget.style.color = 'var(--color-accent)'; e.currentTarget.style.borderColor = 'var(--color-accent)' }}
              onMouseLeave={e => { e.currentTarget.style.color = 'var(--color-text-tertiary)'; e.currentTarget.style.borderColor = 'var(--color-border)' }}
            >
              <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/>
                <path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/>
              </svg>
            </button>
          )}
          {onDelete && (
            <button
              onClick={(e) => { e.stopPropagation(); onDelete(template.id) }}
              title="删除"
              style={{ width: 22, height: 22, borderRadius: 5, display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'var(--color-surface)', border: '1px solid var(--color-border)', color: 'var(--color-text-tertiary)', cursor: 'pointer', transition: 'all 120ms' }}
              onMouseEnter={e => { e.currentTarget.style.color = 'var(--color-error)'; e.currentTarget.style.borderColor = 'var(--color-error)' }}
              onMouseLeave={e => { e.currentTarget.style.color = 'var(--color-text-tertiary)'; e.currentTarget.style.borderColor = 'var(--color-border)' }}
            >
              <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <polyline points="3 6 5 6 21 6"/>
                <path d="M19 6l-1 14H6L5 6"/>
              </svg>
            </button>
          )}
        </div>
      )}
    </div>
  )
}

// ─── Main PromptLibraryPanel ───────────────────────────────────────────────

interface PromptLibraryPanelProps {
  /** Called when the user wants to insert a filled template into the composer */
  onInsert: (content: string) => void
  onClose: () => void
}

export default function PromptLibraryPanel({ onInsert, onClose }: PromptLibraryPanelProps) {
  const [templates, setTemplates] = useState<PromptTemplate[]>([])
  const [recentTemplates, setRecentTemplates] = useState<PromptTemplate[]>([])
  const [categories, setCategories] = useState<string[]>([])
  const [selectedCategory, setSelectedCategory] = useState<string | null>(null)
  const [search, setSearch] = useState('')
  const [loading, setLoading] = useState(true)
  const [fillModalTemplate, setFillModalTemplate] = useState<PromptTemplate | null>(null)
  const [editModalTemplate, setEditModalTemplate] = useState<PromptTemplate | null>(null)
  const [showCreateModal, setShowCreateModal] = useState(false)
  const [confirmDelete, setConfirmDelete] = useState<string | null>(null)

  // Load data
  useEffect(() => {
    const load = async () => {
      try {
        const [all, cats, recent] = await Promise.all([
          window.electronAPI.promptList(),
          window.electronAPI.promptCategories(),
          window.electronAPI.promptRecent(5),
        ])
        setTemplates(all)
        setCategories(cats)
        setRecentTemplates(recent)
      } finally {
        setLoading(false)
      }
    }
    load()
  }, [])

  // Refresh after mutation
  const refresh = async () => {
    const [all, cats, recent] = await Promise.all([
      window.electronAPI.promptList(),
      window.electronAPI.promptCategories(),
      window.electronAPI.promptRecent(5),
    ])
    setTemplates(all)
    setCategories(cats)
    setRecentTemplates(recent)
  }

  // Filter templates
  const displayed = templates.filter(t => {
    const matchesCategory = selectedCategory === null || t.category === selectedCategory
    const q = search.trim().toLowerCase()
    const matchesSearch = !q || t.name.toLowerCase().includes(q) || t.description.toLowerCase().includes(q) || t.tags.some(tag => tag.toLowerCase().includes(q))
    return matchesCategory && matchesSearch
  })

  const handleUse = async (t: PromptTemplate) => {
    const vars = extractVariables(t.content)
    if (vars.length > 0) {
      setFillModalTemplate(t)
    } else {
      // No vars — record usage and insert directly
      await window.electronAPI.promptUse(t.id)
      onInsert(t.content)
    }
  }

  const handleFill = async (content: string) => {
    if (fillModalTemplate) {
      await window.electronAPI.promptUse(fillModalTemplate.id)
    }
    onInsert(content)
    setFillModalTemplate(null)
  }

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && allFilled) {
      e.preventDefault()
      handleFill(preview)
    }
  }

  const handleSave = async (data: Omit<PromptTemplate, 'id' | 'builtin' | 'order' | 'createdAt' | 'usageCount'>) => {
    try {
      if (editModalTemplate) {
        await window.electronAPI.promptUpdate(editModalTemplate.id, data)
      } else {
        await window.electronAPI.promptCreate(data)
      }
      setEditModalTemplate(null)
      setShowCreateModal(false)
      await refresh()
    } catch (e) {
      console.error('Failed to save template:', e)
      setEditModalTemplate(null)
      setShowCreateModal(false)
    }
  }

  const handleDelete = async (id: string) => {
    try {
      await window.electronAPI.promptDelete(id)
      setConfirmDelete(null)
      await refresh()
    } catch (e) {
      console.error('Failed to delete template:', e)
    }
  }

  // Keyboard: close on Escape
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose() }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  return (
    <>
      <div
        style={{
          position: 'fixed', inset: 0, zIndex: 150,
          background: 'rgba(0,0,0,0.45)',
          backdropFilter: 'blur(2px)',
        }}
        onClick={onClose}
      />
      <div style={{
        position: 'fixed', top: 0, right: 0, bottom: 0, zIndex: 151,
        width: 360,
        background: 'var(--color-surface)',
        borderLeft: '1px solid var(--color-border)',
        display: 'flex', flexDirection: 'column',
        boxShadow: '-8px 0 32px rgba(0,0,0,0.4)',
        animation: 'slideInPanel 200ms ease-out',
      }}>
        {/* Header */}
        <div style={{
          display: 'flex', alignItems: 'center', justifyContent: 'space-between',
          padding: '14px 16px',
          borderBottom: '1px solid var(--color-border-subtle)',
          flexShrink: 0,
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="var(--color-accent)" strokeWidth="1.8">
              <path d="M4 6h16M4 12h16M4 18h7"/>
            </svg>
            <span style={{ fontSize: 14, fontWeight: 600, color: 'var(--color-text-primary)' }}>提示词库</span>
            <span style={{ fontSize: 11, color: 'var(--color-text-tertiary)', fontFamily: 'var(--font-mono)' }}>({templates.length})</span>
          </div>
          <div style={{ display: 'flex', gap: 6 }}>
            <button
              onClick={() => setShowCreateModal(true)}
              title="新建模板"
              style={{ height: 28, padding: '0 10px', borderRadius: 6, background: 'var(--color-accent)', border: 'none', color: '#fff', fontSize: 11.5, fontWeight: 500, cursor: 'pointer', transition: 'all 120ms', display: 'flex', alignItems: 'center', gap: 4 }}
              onMouseEnter={e => (e.currentTarget.style.background = 'var(--color-accent-hover)')}
              onMouseLeave={e => (e.currentTarget.style.background = 'var(--color-accent)')}
            >
              <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
                <line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/>
              </svg>
              新建
            </button>
            <button onClick={onClose}
              style={{ width: 28, height: 28, borderRadius: 6, display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--color-text-tertiary)', background: 'transparent', transition: 'all 120ms' }}
              onMouseEnter={e => { e.currentTarget.style.background = 'var(--color-surface-raised)'; e.currentTarget.style.color = 'var(--color-text-primary)' }}
              onMouseLeave={e => { e.currentTarget.style.background = 'transparent'; e.currentTarget.style.color = 'var(--color-text-tertiary)' }}
            >
              <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2">
                <line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/>
              </svg>
            </button>
          </div>
        </div>

        {/* Search */}
        <div style={{ padding: '10px 12px', borderBottom: '1px solid var(--color-border-subtle)', flexShrink: 0 }}>
          <div style={{ position: 'relative' }}>
            <div style={{ position: 'absolute', left: 10, top: '50%', transform: 'translateY(-50%)', color: 'var(--color-text-tertiary)', pointerEvents: 'none', display: 'flex' }}>
              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2">
                <circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/>
              </svg>
            </div>
            <input
              type="text"
              value={search}
              onChange={e => setSearch(e.target.value)}
              placeholder="搜索模板…"
              style={{
                width: '100%', padding: '7px 10px 7px 30px',
                background: 'var(--color-surface-raised)',
                border: '1px solid var(--color-border-subtle)',
                borderRadius: 'var(--radius-sm)',
                color: 'var(--color-text-primary)', fontSize: 12.5,
                outline: 'none', fontFamily: 'var(--font-ui)',
                transition: 'border-color 150ms',
              }}
              onFocus={e => (e.currentTarget.style.borderColor = 'var(--color-accent)')}
              onBlur={e => (e.currentTarget.style.borderColor = 'var(--color-border-subtle)')}
            />
          </div>
        </div>

        {/* Category tabs */}
        <div style={{ display: 'flex', gap: 4, padding: '8px 12px', borderBottom: '1px solid var(--color-border-subtle)', overflowX: 'auto', flexShrink: 0 }}>
          <CatTab label="全部" count={templates.length} active={selectedCategory === null} onClick={() => setSelectedCategory(null)} />
          {categories.map(cat => (
            <CatTab
              key={cat}
              label={cat}
              count={templates.filter(t => t.category === cat).length}
              active={selectedCategory === cat}
              onClick={() => setSelectedCategory(selectedCategory === cat ? null : cat)}
            />
          ))}
        </div>

        {/* Content */}
        <div style={{ flex: 1, overflowY: 'auto', padding: '10px 10px' }}>
          {loading ? (
            <div style={{ padding: '32px 0', textAlign: 'center', color: 'var(--color-text-tertiary)', fontSize: 12 }}>加载中…</div>
          ) : (
            <>
              {/* Recently used */}
              {!search && !selectedCategory && recentTemplates.length > 0 && (
                <div style={{ marginBottom: 16 }}>
                  <div style={{ fontSize: 10.5, fontWeight: 700, color: 'var(--color-text-tertiary)', letterSpacing: '0.07em', textTransform: 'uppercase', padding: '0 4px 8px' }}>
                    最近使用
                  </div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                    {recentTemplates.map(t => (
                      <TemplateCard
                        key={t.id}
                        template={t}
                        onUse={handleUse}
                        onEdit={!t.builtin ? (template) => setEditModalTemplate(template) : undefined}
                        onDelete={!t.builtin ? (id) => setConfirmDelete(id) : undefined}
                      />
                    ))}
                  </div>
                  <div style={{ height: 1, background: 'var(--color-border-subtle)', margin: '14px 0 10px' }} />
                </div>
              )}

              {/* All templates */}
              <div style={{ fontSize: 10.5, fontWeight: 700, color: 'var(--color-text-tertiary)', letterSpacing: '0.07em', textTransform: 'uppercase', padding: '0 4px 8px' }}>
                {search ? `搜索结果 (${displayed.length})` : selectedCategory ?? '全部模板'}
              </div>

              {displayed.length === 0 && (
                <div style={{ padding: '24px 8px', textAlign: 'center', color: 'var(--color-text-tertiary)', fontSize: 12 }}>
                  {search ? '没有匹配的模板' : '此分类暂无模板'}
                </div>
              )}

              <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                {displayed
                  .filter(t => !recentTemplates.some(r => r.id === t.id))
                  .map(t => (
                    <TemplateCard
                      key={t.id}
                      template={t}
                      onUse={handleUse}
                      onEdit={!t.builtin ? (template) => setEditModalTemplate(template) : undefined}
                      onDelete={!t.builtin ? (id) => setConfirmDelete(id) : undefined}
                    />
                  ))}
              </div>
            </>
          )}
        </div>

        {/* Footer tip */}
        <div style={{ padding: '8px 14px', borderTop: '1px solid var(--color-border-subtle)', flexShrink: 0 }}>
          <span style={{ fontSize: 10.5, color: 'var(--color-text-tertiary)' }}>
            点击模板直接使用 · {{变量}} 自动提示填充
          </span>
        </div>
      </div>

      {/* Variable fill modal */}
      {fillModalTemplate && (
        <VariableFillModal
          template={fillModalTemplate}
          onFill={handleFill}
          onCancel={() => setFillModalTemplate(null)}
        />
      )}

      {/* Create / Edit modal */}
      {(showCreateModal || editModalTemplate) && (
        <TemplateFormModal
          initial={editModalTemplate ?? undefined}
          onSave={handleSave}
          onCancel={() => { setEditModalTemplate(null); setShowCreateModal(false) }}
        />
      )}

      {/* Delete confirm */}
      {confirmDelete && (
        <div style={{
          position: 'fixed', inset: 0, zIndex: 400,
          background: 'rgba(0,0,0,0.6)', backdropFilter: 'blur(4px)',
          display: 'flex', alignItems: 'center', justifyContent: 'center',
        }}
          onClick={() => setConfirmDelete(null)}
        >
          <div style={{
            background: 'var(--color-surface)', border: '1px solid var(--color-border)',
            borderRadius: 'var(--radius-lg)', padding: '20px 24px', maxWidth: 320,
            boxShadow: '0 16px 48px rgba(0,0,0,0.5)',
            animation: 'modalPop 120ms ease-out',
          }}>
            <div style={{ fontSize: 14, fontWeight: 600, color: 'var(--color-text-primary)', marginBottom: 8 }}>确认删除</div>
            <div style={{ fontSize: 13, color: 'var(--color-text-secondary)', marginBottom: 20, lineHeight: 1.5 }}>
              删除后无法恢复，确定要删除此模板吗？
            </div>
            <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
              <button onClick={() => setConfirmDelete(null)}
                style={{ padding: '6px 14px', borderRadius: 'var(--radius-sm)', fontSize: 12.5, background: 'var(--color-surface-raised)', border: '1px solid var(--color-border)', color: 'var(--color-text-secondary)', cursor: 'pointer' }}
              >取消</button>
              <button onClick={() => handleDelete(confirmDelete)}
                style={{ padding: '6px 14px', borderRadius: 'var(--radius-sm)', fontSize: 12.5, background: 'var(--color-error)', border: 'none', color: '#fff', cursor: 'pointer', fontWeight: 500 }}
              >删除</button>
            </div>
          </div>
        </div>
      )}

      <style>{`
        @keyframes slideInPanel { from { transform: translateX(100%); } to { transform: none; } }
        @keyframes modalPop { from { transform: scale(0.96); opacity: 0; } to { transform: none; opacity: 1; } }
      `}</style>
    </>
  )
}

// ─── Category tab ──────────────────────────────────────────────────────────

function CatTab({ label, count, active, onClick }: { label: string; count: number; active: boolean; onClick: () => void }) {
  return (
    <button
      onClick={onClick}
      style={{
        display: 'flex', alignItems: 'center', gap: 5,
        padding: '4px 10px', borderRadius: 20, flexShrink: 0,
        background: active ? 'var(--color-accent)' : 'var(--color-surface-raised)',
        border: `1px solid ${active ? 'var(--color-accent)' : 'var(--color-border-subtle)'}`,
        color: active ? '#fff' : 'var(--color-text-secondary)',
        fontSize: 11.5, cursor: 'pointer', transition: 'all 130ms',
        whiteSpace: 'nowrap',
      }}
    >
      {label}
      <span style={{
        fontSize: 9.5, fontWeight: 700,
        color: active ? 'rgba(255,255,255,0.75)' : 'var(--color-text-tertiary)',
      }}>{count}</span>
    </button>
  )
}
