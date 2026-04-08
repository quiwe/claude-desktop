import { useRef, useEffect, useState, useCallback } from 'react'
import { useStore } from '../store/appStore'
import type { Message, Conversation, SystemMessage, AttachedFile, SkillData } from '../types'

const SUGGESTIONS = [
  '帮我写一个冒泡排序算法',
  '解释 RESTful API 的设计原则',
  '用 Python 写一个 HTTP 服务器',
]

function fmtTime(ts: number) {
  return new Date(ts).toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' })
}

// ─── Markdown renderer ───────────────────────────────────────────────────────
function renderMd(text: string): string {
  if (!text) return ''
  return text
    // Inline math: \(...\) → styled span
    .replace(/\\\(([^)]+)\\\)/g, '<span class="math-inline">$1</span>')
    // Block math: $$...$$ → styled div
    .replace(/\$\$([\s\S]+?)\$\$/g, '<div class="math-block">$1</div>')
    .replace(/```(\w*)\n?([\s\S]*?)```/g, (_, lang, code) => {
      const escaped = code.trim().replace(/</g, '&lt;').replace(/>/g, '&gt;')
      return `<pre><code>${escaped}</code></pre>`
    })
    .replace(/`([^`]+)`/g, '<code>$1</code>')
    .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
    .replace(/\*([^*]+)\*/g, '<em>$1</em>')
    .replace(/\[([^\]]+)\]\(([^)]+)\)/g, '<a href="$2" target="_blank" rel="noopener">$1</a>')
    .replace(/^### (.+)$/gm, '<h3>$1</h3>')
    .replace(/^## (.+)$/gm, '<h2>$1</h2>')
    .replace(/^# (.+)$/gm, '<h1>$1</h1>')
    .replace(/^> (.+)$/gm, '<blockquote>$1</blockquote>')
    .replace(/^---$/gm, '<hr/>')
    .replace(/^(\d+)\. (.+)$/gm, '<li value="$1">$2</li>')
    .replace(/^- (.+)$/gm, '<li>$1</li>')
    .replace(/\n{2,}/g, '</p><p>')
    .replace(/\n/g, '<br/>')
    .replace(/^(?!<[hplbtoa]|<li)(.+)$/gm, (_, t) => t.startsWith('<') ? t : t)
}

// ─── System message card ─────────────────────────────────────────────────────
function SystemMessageCard({ msg }: { msg: SystemMessage }) {
  const { dismissSystemMessage } = useStore()

  const config = {
    error: {
      bg: 'rgba(212, 78, 78, 0.07)',
      border: 'rgba(212, 78, 78, 0.22)',
      iconBg: 'rgba(212, 78, 78, 0.14)',
      iconColor: '#d44e4e',
      label: '错误',
      labelColor: '#d44e4e',
    },
    warning: {
      bg: 'rgba(196, 138, 42, 0.07)',
      border: 'rgba(196, 138, 42, 0.22)',
      iconBg: 'rgba(196, 138, 42, 0.14)',
      iconColor: '#c48a2a',
      label: '警告',
      labelColor: '#c48a2a',
    },
    info: {
      bg: 'rgba(45, 127, 249, 0.06)',
      border: 'rgba(45, 127, 249, 0.18)',
      iconBg: 'rgba(45, 127, 249, 0.12)',
      iconColor: '#2d7ff9',
      label: '提示',
      labelColor: '#2d7ff9',
    },
  }[msg.type]

  return (
    <div style={{
      display: 'flex', alignItems: 'flex-start', gap: 10, marginBottom: 10,
      background: config.bg, border: `1px solid ${config.border}`,
      borderRadius: 9, padding: '10px 12px',
    }}>
      <div style={{
        width: 22, height: 22, borderRadius: 6, flexShrink: 0, marginTop: 1,
        background: config.iconBg, display: 'flex', alignItems: 'center', justifyContent: 'center',
      }}>
        {msg.type === 'error' ? (
          <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke={config.iconColor} strokeWidth="2.5">
            <circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/>
          </svg>
        ) : msg.type === 'warning' ? (
          <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke={config.iconColor} strokeWidth="2.5">
            <path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/>
            <line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/>
          </svg>
        ) : (
          <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke={config.iconColor} strokeWidth="2.5">
            <circle cx="12" cy="12" r="10"/><line x1="12" y1="16" x2="12" y2="12"/><line x1="12" y1="8" x2="12.01" y2="8"/>
          </svg>
        )}
      </div>
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 2 }}>
          <span style={{ fontSize: 12, fontWeight: 600, color: config.labelColor }}>{config.label}</span>
          <span style={{ fontSize: 10.5, color: 'var(--color-text-tertiary)' }}>{fmtTime(msg.timestamp)}</span>
        </div>
        <p style={{ fontSize: 12.5, color: 'var(--color-text-secondary)', lineHeight: 1.55, margin: 0 }}>{msg.message}</p>
        {msg.detail && (
          <p style={{ fontSize: 11, color: 'var(--color-text-tertiary)', lineHeight: 1.5, margin: '3px 0 0', fontFamily: 'var(--font-mono)' }}>
            {msg.detail}
          </p>
        )}
      </div>
      <button
        onClick={() => dismissSystemMessage(msg.id)}
        style={{ width: 20, height: 20, borderRadius: 4, flexShrink: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--color-text-tertiary)', transition: 'all 120ms', marginTop: 1 }}
        onMouseEnter={e => { e.currentTarget.style.background = 'var(--color-surface-raised)'; e.currentTarget.style.color = 'var(--color-text-primary)' }}
        onMouseLeave={e => { e.currentTarget.style.background = 'transparent'; e.currentTarget.style.color = 'var(--color-text-tertiary)' }}
      >
        <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
          <line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/>
        </svg>
      </button>
    </div>
  )
}

// ─── Model selector ─────────────────────────────────────────────────────────
function ModelSelector() {
  const { settings, setSettings, isStreaming } = useStore()
  const [open, setOpen] = useState(false)
  const localConnectionStatus = useStore(s => s.localConnectionStatus)

  const localModel = settings.localProvider?.enabled ? settings.localProvider?.model : null
  const apiModel = settings.model?.trim() || null

  // No models configured
  if (!localModel && !apiModel) return null

  const activeModel = localModel || apiModel

  const connDotColor = localConnectionStatus === 'connected' ? 'var(--color-success)'
    : localConnectionStatus === 'error' || localConnectionStatus === 'disconnected' ? 'var(--color-error)'
    : 'var(--color-text-tertiary)'

  // Only one model available — show static pill
  if (!localModel || !apiModel) {
    return (
      <div style={{
        display: 'flex', alignItems: 'center', gap: 5,
        padding: '3px 9px', borderRadius: 20,
        background: 'var(--color-surface-raised)',
        border: '1px solid var(--color-border-subtle)',
        fontSize: 11, color: 'var(--color-text-tertiary)',
        fontFamily: 'var(--font-mono)', letterSpacing: '-0.2px',
      }}>
        <div style={{ width: 5, height: 5, borderRadius: '50%', background: localModel ? connDotColor : 'var(--color-success)', flexShrink: 0 }} />
        {activeModel}
      </div>
    )
  }

  // Both local and API models available — show dropdown
  const switchToLocal = async () => {
    setOpen(false)
    const updated = await window.electronAPI.setSettings({ localProvider: { ...settings.localProvider, enabled: true } })
    setSettings(updated as typeof settings)
  }

  const switchToApi = async () => {
    setOpen(false)
    const updated = await window.electronAPI.setSettings({ localProvider: { ...settings.localProvider, enabled: false } })
    setSettings(updated as typeof settings)
  }

  return (
    <div style={{ position: 'relative' }}>
      <button
        onClick={() => setOpen(o => !o)}
        disabled={isStreaming}
        title="切换模型"
        style={{
          display: 'flex', alignItems: 'center', gap: 5,
          padding: '3px 9px', borderRadius: 20,
          background: 'var(--color-surface-raised)',
          border: '1px solid var(--color-border-subtle)',
          fontSize: 11, color: 'var(--color-text-tertiary)',
          fontFamily: 'var(--font-mono)', letterSpacing: '-0.2px',
          cursor: isStreaming ? 'not-allowed' : 'pointer',
          opacity: isStreaming ? 0.6 : 1,
          transition: 'border-color 130ms',
        }}
        onMouseEnter={e => { if (!isStreaming) e.currentTarget.style.borderColor = 'var(--color-accent)' }}
        onMouseLeave={e => e.currentTarget.style.borderColor = 'var(--color-border-subtle)'}
      >
        <div style={{ width: 5, height: 5, borderRadius: '50%', background: localModel ? connDotColor : 'var(--color-success)', flexShrink: 0 }} />
        {activeModel}
        <svg width="9" height="9" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" style={{ opacity: 0.6, flexShrink: 0 }}>
          <polyline points="6 9 12 15 18 9"/>
        </svg>
      </button>

      {open && (
        <>
          <div style={{
            position: 'absolute', right: 0, top: '110%', zIndex: 100,
            background: 'var(--color-surface-raised)',
            border: '1px solid var(--color-border)',
            borderRadius: 10,
            boxShadow: '0 8px 32px rgba(0,0,0,0.5)',
            minWidth: 200,
            overflow: 'hidden',
            animation: 'menuPopIn 120ms ease-out',
          }}>
            {/* Local */}
            <button
              onClick={switchToLocal}
              style={{
                width: '100%', display: 'flex', alignItems: 'center', gap: 8,
                padding: '8px 12px', background: 'transparent',
                color: localModel && settings.localProvider?.enabled ? 'var(--color-accent)' : 'var(--color-text-primary)',
                fontSize: 12, cursor: 'pointer', border: 'none', textAlign: 'left',
                fontFamily: 'var(--font-mono)', transition: 'background 100ms',
              }}
              onMouseEnter={e => e.currentTarget.style.background = 'var(--color-accent-soft)'}
              onMouseLeave={e => e.currentTarget.style.background = 'transparent'}
            >
              <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" style={{ flexShrink: 0, opacity: 0.6 }}>
                <rect x="2" y="3" width="20" height="14" rx="2"/><line x1="8" y1="21" x2="16" y2="21"/><line x1="12" y1="17" x2="12" y2="21"/>
              </svg>
              <span style={{ flex: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{localModel}</span>
              {localModel && settings.localProvider?.enabled && <span style={{ fontSize: 9, color: 'var(--color-accent)', fontWeight: 700 }}>✓</span>}
            </button>

            {/* API */}
            <button
              onClick={switchToApi}
              style={{
                width: '100%', display: 'flex', alignItems: 'center', gap: 8,
                padding: '8px 12px', background: 'transparent',
                color: !settings.localProvider?.enabled ? 'var(--color-accent)' : 'var(--color-text-primary)',
                fontSize: 12, cursor: 'pointer', border: 'none', textAlign: 'left',
                fontFamily: 'var(--font-mono)', transition: 'background 100ms',
              }}
              onMouseEnter={e => e.currentTarget.style.background = 'var(--color-accent-soft)'}
              onMouseLeave={e => e.currentTarget.style.background = 'transparent'}
            >
              <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" style={{ flexShrink: 0, opacity: 0.6 }}>
                <path d="M18 10h-4V4H8l-6 6 6 6v-6h4"/>
              </svg>
              <span style={{ flex: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{apiModel}</span>
              {!settings.localProvider?.enabled && <span style={{ fontSize: 9, color: 'var(--color-accent)', fontWeight: 700 }}>✓</span>}
            </button>
          </div>
          <div style={{ position: 'fixed', inset: 0, zIndex: 99 }} onClick={() => setOpen(false)} />
        </>
      )}
    </div>
  )
}

// ─── Skill badge ─────────────────────────────────────────────────────────────
function SkillBadge() {
  const { activeSkills } = useStore()
  if (!activeSkills.length) return null
  return (
    <div style={{
      display: 'flex', alignItems: 'center', gap: 4,
      padding: '2px 8px', borderRadius: 20,
      background: 'rgba(80, 120, 220, 0.1)',
      border: '1px solid rgba(80, 120, 220, 0.25)',
    }}>
      <svg width="9" height="9" viewBox="0 0 24 24" fill="none" stroke="rgba(100,150,255,0.8)" strokeWidth="2">
        <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/>
      </svg>
      {activeSkills.map((name, i) => (
        <span key={name} style={{
          fontSize: 10, fontWeight: 600, letterSpacing: '0.03em',
          color: 'rgba(120,160,255,0.9)',
        }}>
          {name}{i < activeSkills.length - 1 ? ' + ' : ''}
        </span>
      ))}
    </div>
  )
}

// ─── Skill creation form ────────────────────────────────────────────────────
function SkillCreateForm({ onSubmit, onCancel, onImportGithub }: { onSubmit: (desc: string) => void; onCancel: () => void; onImportGithub: () => void }) {
  const [desc, setDesc] = useState('')
  const taRef = useRef<HTMLTextAreaElement>(null)

  useEffect(() => {
    const ta = taRef.current
    if (!ta) return
    ta.style.height = 'auto'
    ta.style.height = Math.min(ta.scrollHeight, 120) + 'px'
  }, [desc])

  const submit = () => {
    const trimmed = desc.trim()
    if (!trimmed) return
    onSubmit(trimmed)
    setDesc('')
  }

  return (
    <div style={{
      background: 'var(--color-surface)',
      border: '1px solid var(--color-accent)',
      borderRadius: 12,
      boxShadow: '0 0 0 3px var(--color-accent-soft)',
      padding: '10px 14px',
      display: 'flex', flexDirection: 'column', gap: 8,
      marginBottom: 8,
    }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="var(--color-accent)" strokeWidth="2.2">
          <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/>
        </svg>
        <span style={{ fontSize: 12, fontWeight: 600, color: 'var(--color-accent)' }}>创建新技能</span>
        <span style={{ fontSize: 11, color: 'var(--color-text-tertiary)' }}>— 描述技能行为，或直接粘贴其他 AI 的技能定义来转换</span>
      </div>
      <textarea
        ref={taRef}
        value={desc}
        onChange={(e) => setDesc(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); submit() }
          if (e.key === 'Escape') onCancel()
        }}
        placeholder="描述想要的技能，或直接粘贴其他 AI agent 的技能定义（如 GPTs/Claude Skills 的内容）…"
        rows={2}
        autoFocus
        style={{
          resize: 'none', background: 'var(--color-surface-raised)',
          border: '1px solid var(--color-border)', borderRadius: 8,
          color: 'var(--color-text-primary)', fontSize: 13, lineHeight: 1.55,
          padding: '7px 10px', fontFamily: 'var(--font-ui)', outline: 'none',
          transition: 'border-color 150ms',
        }}
        onFocus={(e) => (e.currentTarget.style.borderColor = 'var(--color-accent)')}
        onBlur={(e) => (e.currentTarget.style.borderColor = 'var(--color-border)')}
      />
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <button onClick={onImportGithub}
          style={{ padding: '4px 12px', borderRadius: 6, fontSize: 12, background: 'transparent', border: '1px solid var(--color-border)', color: 'var(--color-text-tertiary)', cursor: 'pointer', transition: 'all 120ms' }}
          onMouseEnter={e => { e.currentTarget.style.borderColor = 'var(--color-text-secondary)'; e.currentTarget.style.color = 'var(--color-text-primary)' }}
          onMouseLeave={e => { e.currentTarget.style.borderColor = 'var(--color-border)'; e.currentTarget.style.color = 'var(--color-text-tertiary)' }}
        >从 GitHub 导入</button>
        <div style={{ display: 'flex', gap: 6 }}>
        <button onClick={onCancel}
          style={{ padding: '4px 12px', borderRadius: 6, fontSize: 12, background: 'transparent', border: '1px solid var(--color-border)', color: 'var(--color-text-tertiary)', cursor: 'pointer', transition: 'all 120ms' }}
          onMouseEnter={e => { e.currentTarget.style.borderColor = 'var(--color-text-secondary)'; e.currentTarget.style.color = 'var(--color-text-primary)' }}
          onMouseLeave={e => { e.currentTarget.style.borderColor = 'var(--color-border)'; e.currentTarget.style.color = 'var(--color-text-tertiary)' }}
        >取消</button>
        <button onClick={submit} disabled={!desc.trim()}
          style={{ padding: '4px 12px', borderRadius: 6, fontSize: 12, background: 'var(--color-accent)', border: 'none', color: '#fff', cursor: 'pointer', opacity: desc.trim() ? 1 : 0.4, transition: 'opacity 120ms, background 120ms' }}
          onMouseEnter={e => { if (desc.trim()) e.currentTarget.style.background = 'var(--color-accent-hover)' }}
          onMouseLeave={e => (e.currentTarget.style.background = 'var(--color-accent)')}
        >生成技能配置</button>
        </div>
      </div>
    </div>
  )
}

// ─── GitHub Import Modal ────────────────────────────────────────────────────

interface GitHubSkillPreview {
  name: string
  description: string
  instruction: string
  format: string
  zipBase64?: string
  rawUrl?: string
  selected: boolean
}

function GitHubImportModal({ onClose }: { onClose: () => void }) {
  const [url, setUrl] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [skills, setSkills] = useState<GitHubSkillPreview[]>([])
  const [importing, setImporting] = useState(false)
  const [importResult, setImportResult] = useState<{ ok: boolean; message: string } | null>(null)
  const { setAvailableSkills } = useStore()

  const fetchSkills = async () => {
    if (!url.trim()) return
    setLoading(true)
    setError('')
    setSkills([])
    setImportResult(null)
    try {
      const result = await window.electronAPI.importSkillFromGithub(url.trim())
      if (!result.ok) {
        setError(result.error ?? '导入失败')
        return
      }
      if (result.skills) {
        setSkills(result.skills.map(s => ({ ...s, selected: true })))
      }
    } catch (e) {
      setError(String(e))
    } finally {
      setLoading(false)
    }
  }

  const toggleSkill = (idx: number) => {
    setSkills(prev => prev.map((s, i) => i === idx ? { ...s, selected: !s.selected } : s))
  }

  const importSelected = async () => {
    const selected = skills.filter(s => s.selected)
    if (selected.length === 0) return
    setImporting(true)
    let ok = 0; let fail = 0
    for (const skill of selected) {
      try {
        const skillData = {
          name: skill.name,
          description: skill.description,
          instruction: skill.instruction,
          tags: [],
          triggers: [{ keyword: skill.name.split('-')[0], field: 'content' as const }],
          priority: 10,
          hidden: false,
        }
        const result = await window.electronAPI.saveSkill(skillData)
        if (result.ok) ok++; else fail++
      } catch { fail++ }
    }
    if (ok > 0) {
      const all = await window.electronAPI.getAllSkills()
      setAvailableSkills(all)
    }
    setImportResult({ ok: ok > 0, message: fail === 0 ? `成功导入 ${ok} 个技能` : `导入完成：${ok} 成功，${fail} 失败` })
    setImporting(false)
  }

  return (
    <div
      style={{
        position: 'fixed', inset: 0, zIndex: 300,
        background: 'rgba(0,0,0,0.65)', backdropFilter: 'blur(6px)',
        display: 'flex', alignItems: 'center', justifyContent: 'center',
      }}
      onClick={(e) => { if (e.target === e.currentTarget) onClose() }}
    >
      <div style={{
        width: '100%', maxWidth: 620,
        background: 'var(--color-surface)',
        border: '1px solid var(--color-border)',
        borderRadius: 14,
        boxShadow: '0 24px 64px rgba(0,0,0,0.6)',
        maxHeight: '85vh', display: 'flex', flexDirection: 'column',
        animation: 'modalPop 150ms ease-out',
      }}>
        {/* Header */}
        <div style={{
          padding: '16px 20px', borderBottom: '1px solid var(--color-border-subtle)',
          display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexShrink: 0,
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <div style={{
              width: 30, height: 30, borderRadius: 8,
              background: 'rgba(59,130,246,0.15)',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
            }}>
              <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor" style={{ color: 'var(--color-accent)' }}>
                <path d="M12 0C5.37 0 0 5.37 0 12c0 5.31 3.435 9.795 8.205 11.385.6.105.825-.255.825-.57 0-.285-.015-1.23-.015-2.235-3.015.555-3.795-.735-4.035-1.41-.135-.345-.72-1.41-1.23-1.695-.42-.225-1.02-.78-.015-.795.945-.015 1.62.87 1.845 1.23 1.08 1.815 2.805 1.305 3.495.99.105-.78.42-1.305.765-1.605-2.67-.3-5.46-1.335-5.46-5.925 0-1.305.465-2.385 1.23-3.225-.12-.3-.54-1.53.12-3.18 0 0 1.005-.315 3.3 1.23.96-.27 1.98-.405 3-.405s2.04.135 3 .405c2.295-1.56 3.3-1.23 3.3-1.23.66 1.65.24 2.88.12 3.18.765.84 1.23 1.905 1.23 3.225 0 4.605-2.805 5.625-5.475 5.925.435.375.81 1.095.81 2.22 0 1.605-.015 2.895-.015 3.3 0 .315.225.69.825.57A12.02 12.02 0 0 0 24 12c0-6.63-5.37-12-12-12z"/>
              </svg>
            </div>
            <div>
              <div style={{ fontSize: 14, fontWeight: 600, color: 'var(--color-text-primary)' }}>从 GitHub 导入技能</div>
              <div style={{ fontSize: 11.5, color: 'var(--color-text-tertiary)', marginTop: 1 }}>
                支持 Claude Code / OpenClaw 格式
              </div>
            </div>
          </div>
          <button onClick={onClose}
            style={{ width: 28, height: 28, borderRadius: 6, display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--color-text-tertiary)', transition: 'all 120ms' }}
            onMouseEnter={e => { e.currentTarget.style.background = 'var(--color-surface-raised)'; e.currentTarget.style.color = 'var(--color-text-primary)' }}
            onMouseLeave={e => { e.currentTarget.style.background = 'transparent'; e.currentTarget.style.color = 'var(--color-text-tertiary)' }}
          >
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2">
              <line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/>
            </svg>
          </button>
        </div>

        {/* URL input */}
        <div style={{ padding: '14px 20px', borderBottom: '1px solid var(--color-border-subtle)', flexShrink: 0 }}>
          <div style={{ display: 'flex', gap: 8 }}>
            <input
              value={url}
              onChange={e => setUrl(e.target.value)}
              onKeyDown={e => { if (e.key === 'Enter') fetchSkills() }}
              placeholder="粘贴 GitHub URL，如：github.com/alirezarezvani/claude-skills/engineering-team/senior-backend"
              style={{
                flex: 1, padding: '8px 12px',
                background: 'var(--color-surface-raised)',
                border: '1px solid var(--color-border)',
                borderRadius: 8,
                color: 'var(--color-text-primary)',
                fontSize: 12.5, fontFamily: 'var(--font-mono)',
                outline: 'none', transition: 'border-color 150ms',
              }}
              onFocus={e => (e.currentTarget.style.borderColor = 'var(--color-accent)')}
              onBlur={e => (e.currentTarget.style.borderColor = 'var(--color-border)')}
            />
            <button
              onClick={fetchSkills}
              disabled={loading || !url.trim()}
              style={{
                padding: '0 16px', height: 36, borderRadius: 8,
                background: url.trim() ? 'var(--color-accent)' : 'var(--color-surface-raised)',
                border: 'none',
                color: url.trim() ? '#fff' : 'var(--color-text-tertiary)',
                fontSize: 13, fontWeight: 500, cursor: url.trim() ? 'pointer' : 'not-allowed',
                opacity: loading ? 0.6 : 1,
                transition: 'all 150ms', whiteSpace: 'nowrap',
              }}
            >
              {loading ? '搜索中…' : '搜索技能'}
            </button>
          </div>
          {error && (
            <div style={{ marginTop: 8, fontSize: 12, color: 'var(--color-error)' }}>{error}</div>
          )}
          <div style={{ marginTop: 8, fontSize: 11, color: 'var(--color-text-tertiary)' }}>
            支持格式：URL 指向技能目录（包含 SKILL.md 或 .zip）、或仓库根目录（自动扫描所有技能）
          </div>
        </div>

        {/* Skills list */}
        {skills.length > 0 && (
          <div style={{ flex: 1, overflowY: 'auto', padding: '12px 20px', display: 'flex', flexDirection: 'column', gap: 8 }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 4 }}>
              <span style={{ fontSize: 12, color: 'var(--color-text-secondary)' }}>
                找到 {skills.length} 个技能，已选择 {skills.filter(s => s.selected).length} 个
              </span>
              <button onClick={() => setSkills(prev => prev.map(s => ({ ...s, selected: !s.selected })))}
                style={{ fontSize: 11.5, color: 'var(--color-accent)', cursor: 'pointer', background: 'none', border: 'none' }}>
                {skills.every(s => s.selected) ? '取消全选' : '全选'}
              </button>
            </div>
            {skills.map((skill, idx) => (
              <div key={idx} onClick={() => toggleSkill(idx)}
                style={{
                  padding: '10px 14px', borderRadius: 10,
                  background: skill.selected ? 'var(--color-accent-soft)' : 'var(--color-surface-raised)',
                  border: `1px solid ${skill.selected ? 'rgba(59,130,246,0.3)' : 'var(--color-border-subtle)'}`,
                  cursor: 'pointer', transition: 'all 130ms', display: 'flex', gap: 12, alignItems: 'flex-start',
                }}>
                {/* Checkbox */}
                <div style={{
                  width: 18, height: 18, borderRadius: 4, flexShrink: 0, marginTop: 2,
                  background: skill.selected ? 'var(--color-accent)' : 'transparent',
                  border: `1.5px solid ${skill.selected ? 'var(--color-accent)' : 'var(--color-border)'}`,
                  display: 'flex', alignItems: 'center', justifyContent: 'center',
                  transition: 'all 130ms',
                }}>
                  {skill.selected && (
                    <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="3">
                      <polyline points="20 6 9 17 4 12"/>
                    </svg>
                  )}
                </div>
                {/* Info */}
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 3 }}>
                    <span style={{ fontSize: 13, fontWeight: 600, color: 'var(--color-text-primary)' }}>{skill.name}</span>
                    <span style={{ fontSize: 9.5, fontWeight: 700, padding: '1px 5px', borderRadius: 4, background: skill.format === 'zip' ? 'rgba(255,180,50,0.15)' : 'rgba(59,130,246,0.1)', color: skill.format === 'zip' ? 'rgba(255,180,50,0.9)' : 'var(--color-accent)', border: `1px solid ${skill.format === 'zip' ? 'rgba(255,180,50,0.3)' : 'rgba(59,130,246,0.2)'}` }}>
                      {skill.format === 'zip' ? 'ZIP · 含脚本' : skill.format === 'sk-md' ? 'SKILL.md' : 'config.json'}
                    </span>
                  </div>
                  <div style={{ fontSize: 11.5, color: 'var(--color-text-tertiary)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    {skill.description || skill.instruction.slice(0, 80).replace(/[#*`]/g, '')}
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}

        {/* Footer */}
        <div style={{ padding: '12px 20px', borderTop: '1px solid var(--color-border-subtle)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexShrink: 0 }}>
          {importResult ? (
            <span style={{ fontSize: 12, color: importResult.ok ? 'var(--color-success)' : 'var(--color-error)' }}>
              {importResult.message}
            </span>
          ) : <span />}
          <div style={{ display: 'flex', gap: 8 }}>
            <button onClick={onClose}
              style={{ padding: '7px 16px', borderRadius: 8, fontSize: 13, background: 'transparent', border: '1px solid var(--color-border)', color: 'var(--color-text-secondary)', cursor: 'pointer', transition: 'all 120ms' }}
              onMouseEnter={e => { e.currentTarget.style.background = 'var(--color-surface-raised)'; e.currentTarget.style.color = 'var(--color-text-primary)' }}
              onMouseLeave={e => { e.currentTarget.style.background = 'transparent'; e.currentTarget.style.color = 'var(--color-text-secondary)' }}
            >关闭</button>
            <button
              onClick={importSelected}
              disabled={importing || skills.filter(s => s.selected).length === 0}
              style={{
                padding: '7px 18px', borderRadius: 8, fontSize: 13, fontWeight: 500,
                background: skills.filter(s => s.selected).length > 0 ? 'var(--color-accent)' : 'var(--color-surface-raised)',
                border: 'none',
                color: skills.filter(s => s.selected).length > 0 ? '#fff' : 'var(--color-text-tertiary)',
                cursor: skills.filter(s => s.selected).length > 0 ? 'pointer' : 'not-allowed',
                opacity: importing ? 0.6 : 1, transition: 'all 150ms',
              }}
            >
              {importing ? '导入中…' : `导入选中的技能 (${skills.filter(s => s.selected).length})`}
            </button>
          </div>
        </div>
      </div>
      <style>{`
        @keyframes modalPop { from { transform: scale(0.96); opacity: 0; } to { transform: none; opacity: 1; } }
      `}</style>
    </div>
  )
}

// ─── Chat header ─────────────────────────────────────────────────────────────
function ChatHeader() {
  const { conversations, activeId, isStreaming, status, setSettingsOpen, setSkillPanelOpen, toggleLogPanel, logPanelOpen } = useStore()
  const conv = conversations.find((c) => c.id === activeId)

  return (
    <header style={{
      height: 54, display: 'flex', alignItems: 'center',
      padding: '0 20px', flexShrink: 0,
      borderBottom: '1px solid var(--color-border-subtle)',
      background: 'var(--color-canvas)', gap: 16,
      WebkitAppRegion: 'drag' as 'drag',
      userSelect: 'none',
    }}>
      {/* Left: title + status */}
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{
          fontSize: 14, fontWeight: 500, color: 'var(--color-text-primary)',
          overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
          letterSpacing: '-0.1px',
        }}>
          {conv?.title ?? '新对话'}
        </div>
        {status.text && (
          <div style={{
            fontSize: 11, marginTop: 1.5,
            color: status.level === 'error' ? 'var(--color-error)'
              : status.level === 'warning' ? 'var(--color-warning)'
              : 'var(--color-text-tertiary)',
            overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
          }}>
            {status.text}
          </div>
        )}
      </div>

      {/* Right: actions */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexShrink: 0, WebkitAppRegion: 'no-drag' as 'no-drag' }}>
        {/* Model selector */}
        <ModelSelector />

        {/* Active skill badge */}
        <SkillBadge />

        {/* Export */}
        <button
          onClick={async () => {
            if (!activeId) return
            const result = await window.electronAPI.conversationExport(activeId)
            if (result.ok) {
              useStore.getState().setStatus({ text: `已导出至 ${result.path}`, level: 'info' })
            } else if (result.error && result.error !== 'canceled') {
              useStore.getState().setStatus({ text: `导出失败: ${result.error}`, level: 'error' })
            }
          }}
          title="导出会话"
          disabled={!activeId}
          style={{
            width: 30, height: 30, borderRadius: 7, display: 'flex', alignItems: 'center', justifyContent: 'center',
            color: 'var(--color-text-tertiary)', background: 'transparent',
            transition: 'all 150ms', cursor: activeId ? 'pointer' : 'default', opacity: activeId ? 1 : 0.3,
          }}
          onMouseEnter={e => { if (activeId) { e.currentTarget.style.background = 'var(--color-surface-raised)'; e.currentTarget.style.color = 'var(--color-text-primary)' } }}
          onMouseLeave={e => { e.currentTarget.style.background = 'transparent'; e.currentTarget.style.color = 'var(--color-text-tertiary)' }}
        >
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
            <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/>
            <polyline points="7 10 12 15 17 10"/>
            <line x1="12" y1="15" x2="12" y2="3"/>
          </svg>
        </button>

        {/* Streaming indicator */}
        {isStreaming && (
          <div style={{ display: 'flex', alignItems: 'center', gap: 5, fontSize: 11.5, color: 'var(--color-accent)' }}>
            <div style={{ width: 6, height: 6, borderRadius: '50%', background: 'var(--color-accent)', animation: 'pulse 1.4s ease-in-out infinite' }} />
            生成中
          </div>
        )}

        {/* Log panel toggle */}
        <button
          onClick={toggleLogPanel}
          title="日志面板"
          style={{
            width: 30, height: 30, borderRadius: 7, display: 'flex', alignItems: 'center', justifyContent: 'center',
            color: logPanelOpen ? 'var(--color-accent)' : 'var(--color-text-tertiary)',
            background: logPanelOpen ? 'var(--color-accent-soft)' : 'transparent',
            transition: 'all 150ms',
          }}
          onMouseEnter={e => { e.currentTarget.style.background = 'var(--color-surface-raised)'; e.currentTarget.style.color = 'var(--color-text-primary)' }}
          onMouseLeave={e => { e.currentTarget.style.background = logPanelOpen ? 'var(--color-accent-soft)' : 'transparent'; e.currentTarget.style.color = logPanelOpen ? 'var(--color-accent)' : 'var(--color-text-tertiary)' }}
        >
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
            <polyline points="4 17 10 11 4 5"/><line x1="12" y1="19" x2="20" y2="19"/>
          </svg>
        </button>

        {/* Skills */}
        <button
          onClick={() => setSkillPanelOpen(true)}
          title="技能管理"
          style={{
            width: 30, height: 30, borderRadius: 7, display: 'flex', alignItems: 'center', justifyContent: 'center',
            color: 'var(--color-text-tertiary)', transition: 'all 150ms',
          }}
          onMouseEnter={e => { e.currentTarget.style.background = 'var(--color-surface-raised)'; e.currentTarget.style.color = 'var(--color-text-primary)' }}
          onMouseLeave={e => { e.currentTarget.style.background = 'transparent'; e.currentTarget.style.color = 'var(--color-text-tertiary)' }}
        >
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
            <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/>
          </svg>
        </button>

        {/* Settings */}
        <button
          onClick={() => setSettingsOpen(true)}
          title="设置"
          style={{
            width: 30, height: 30, borderRadius: 7, display: 'flex', alignItems: 'center', justifyContent: 'center',
            color: 'var(--color-text-tertiary)', transition: 'all 150ms',
          }}
          onMouseEnter={e => { e.currentTarget.style.background = 'var(--color-surface-raised)'; e.currentTarget.style.color = 'var(--color-text-primary)' }}
          onMouseLeave={e => { e.currentTarget.style.background = 'transparent'; e.currentTarget.style.color = 'var(--color-text-tertiary)' }}
        >
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
            <circle cx="12" cy="12" r="3"/>
            <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83-2.83l.06-.06A1.65 1.65 0 0 0 4.68 15a1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 2.83-2.83l.06.06A1.65 1.65 0 0 0 9 4.68a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 2.83l-.06.06A1.65 1.65 0 0 0 19.4 9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/>
          </svg>
        </button>
      </div>
    </header>
  )
}

// ─── Message item ─────────────────────────────────────────────────────────────
function MessageItem({ msg, streaming = false }: { msg: Message; streaming?: boolean }) {
  const isUser = msg.role === 'user'
  const [copied, setCopied] = useState(false)
  const [hovered, setHovered] = useState(false)
  const [saved, setSaved] = useState(false)
  const { addSystemMessage, setAvailableSkills, patchMessage, conversations, activeId } = useStore()

  const copy = async () => {
    await navigator.clipboard.writeText(msg.content)
    setCopied(true)
    setTimeout(() => setCopied(false), 1800)
  }

  const handleSaveSkill = async () => {
    if (!msg.skillSaveable || saved) return
    try {
      const result = await window.electronAPI.saveSkill(msg.skillSaveable)
      if (result.ok) {
        setSaved(true)
        const skills = await window.electronAPI.getAllSkills()
        setAvailableSkills(skills)
        const sysMsg: SystemMessage = {
          id: crypto.randomUUID(), type: 'info',
          message: `技能 "${msg.skillSaveable!.name}" 创建成功`,
          detail: '已保存到 skills/ 目录并生效', timestamp: Date.now(),
        }
        addSystemMessage(sysMsg)
      } else {
        const sysMsg: SystemMessage = {
          id: crypto.randomUUID(), type: 'error',
          message: `保存失败: ${result.error}`, timestamp: Date.now(),
        }
        addSystemMessage(sysMsg)
      }
    } catch (err) {
      const sysMsg: SystemMessage = {
        id: crypto.randomUUID(), type: 'error',
        message: `保存技能时出错: ${String(err)}`, timestamp: Date.now(),
      }
      addSystemMessage(sysMsg)
    }
  }

  return (
    <div
      style={{ display: 'flex', gap: 10, marginBottom: 2, padding: '3px 0' }}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
    >
      {/* Avatar */}
      <div style={{
        width: 28, height: 28, borderRadius: 8, flexShrink: 0, marginTop: 3,
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        fontSize: 11, fontWeight: 700, letterSpacing: '-0.3px',
        background: isUser ? 'var(--color-surface-raised)' : 'var(--color-surface-raised)',
        border: '1px solid var(--color-border-subtle)',
        color: isUser ? 'var(--color-text-secondary)' : 'var(--color-text-tertiary)',
      }}>
        {isUser ? (
          <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/>
            <circle cx="12" cy="7" r="4"/>
          </svg>
        ) : (
          <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <path d="M12 2L2 7l10 5 10-5-10-5zM2 17l10 5 10-5M2 12l10 5 10-5"/>
          </svg>
        )}
      </div>

      {/* Content */}
      <div style={{ flex: 1, minWidth: 0 }}>
        <div
          style={{
            padding: '10px 14px',
            borderRadius: isUser ? '10px 10px 2px 10px' : '4px 10px 10px 2px',
            background: isUser ? 'var(--color-user-bg)' : 'transparent',
            color: isUser ? '#ffffff' : 'var(--color-text-primary)',
            fontSize: 14, lineHeight: 1.7,
            wordBreak: 'break-word',
            maxWidth: isUser ? '80%' : '100%',
          }}
          className="msg-content"
          dangerouslySetInnerHTML={{ __html: renderMd(msg.content) }}
        />

        {/* Streaming cursor */}
        {streaming && !msg.content.endsWith('▊') && (
          <span className="cursor-blink" />
        )}

        {/* Meta */}
        <div style={{
          display: 'flex', alignItems: 'center', gap: 8, marginTop: 4, marginLeft: 1,
          opacity: hovered ? 1 : 0, transition: 'opacity 150ms',
        }}>
          <span style={{ fontSize: 10.5, color: 'var(--color-text-tertiary)', letterSpacing: '0.02em' }}>
            {fmtTime(msg.timestamp)}
          </span>
          {!isUser && msg.skillSaveable && !streaming && (
            <button
              onClick={handleSaveSkill}
              style={{ fontSize: 10.5, color: saved ? 'var(--color-success)' : 'var(--color-accent)', cursor: 'pointer', transition: 'color 150ms', letterSpacing: '0.02em', fontWeight: saved ? 400 : 600 }}
            >
              {saved ? '已保存' : '保存技能'}
            </button>
          )}
          {!isUser && (
            <button
              onClick={copy}
              style={{ fontSize: 10.5, color: copied ? 'var(--color-success)' : 'var(--color-text-tertiary)', cursor: 'pointer', transition: 'color 150ms', letterSpacing: '0.02em' }}
            >
              {copied ? '已复制' : '复制'}
            </button>
          )}
        </div>
      </div>
    </div>
  )
}

// ─── Composer ────────────────────────────────────────────────────────────────
function Composer({ input, setInput, onSend, onStop, isStreaming, taRef }: {
  input: string; setInput: (v: string) => void
  onSend: () => void; onStop: () => void
  isStreaming: boolean; taRef: React.RefObject<HTMLTextAreaElement | null>
}) {
  const [focused, setFocused] = useState(false)
  const [dragOver, setDragOver] = useState(false)
  const { attachedFiles, addAttachedFiles, removeAttachedFile, setSkillCreating } = useStore()
  const fileInputRef = useRef<HTMLInputElement>(null)

  const handlePickFiles = async () => {
    const files = await window.electronAPI.pickFiles()
    if (files.length > 0) {
      // Read content for each file
      const withContent = await Promise.all(
        files.map(async (f) => {
          try {
            return await window.electronAPI.readFileContent(f as Parameters<typeof window.electronAPI.readFileContent>[0])
          } catch {
            return f
          }
        }),
      )
      addAttachedFiles(withContent as Parameters<typeof addAttachedFiles>[0])
    }
  }

  // Handle drag-and-drop onto the composer area
  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault()
    e.stopPropagation()
    setDragOver(true)
  }
  const handleDragLeave = (e: React.DragEvent) => {
    e.preventDefault()
    setDragOver(false)
  }
  const handleDrop = async (e: React.DragEvent) => {
    e.preventDefault()
    e.stopPropagation()
    setDragOver(false)
    const paths: string[] = []
    for (const item of Array.from(e.dataTransfer.files)) {
      const f = item as File & { path?: string }
      if (f.path) paths.push(f.path)
    }
    if (paths.length === 0) return
    // Map dropped paths to AttachedFile format (mimic pickFiles output)
    const files: Parameters<typeof addAttachedFiles>[0] = paths.map((filePath) => {
      const name = filePath.split('/').pop() ?? filePath
      const ext = name.includes('.') ? name.substring(name.lastIndexOf('.')).toLowerCase() : ''
      const imageExts = ['.png', '.jpg', '.jpeg', '.gif', '.webp', '.bmp']
      return {
        id: crypto.randomUUID(),
        name,
        type: imageExts.includes(ext) ? 'image' : 'text',
        size: 0,
        path: filePath,
        mimeType: imageExts.includes(ext) ? `image/${ext.slice(1)}` : 'text/plain',
      }
    })
    const withContent = await Promise.all(
      files.map(async (f) => {
        try {
          return await window.electronAPI.readFileContent(f as Parameters<typeof window.electronAPI.readFileContent>[0])
        } catch {
          return f
        }
      }),
    )
    addAttachedFiles(withContent as Parameters<typeof addAttachedFiles>[0])
  }

  const formatSize = (bytes: number) => {
    if (bytes === 0) return '—'
    if (bytes < 1024) return `${bytes} B`
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
    return `${(bytes / 1024 / 1024).toFixed(1)} MB`
  }

  return (
    <div
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
      style={{ display: 'flex', flexDirection: 'column', gap: 6 }}
    >
      {/* File preview chips */}
      {attachedFiles.length > 0 && (
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
          {attachedFiles.map((f) => (
            <div key={f.id} style={{
              display: 'flex', alignItems: 'center', gap: 5,
              padding: '4px 8px 4px 10px',
              borderRadius: 20,
              background: f.type === 'image' ? 'rgba(80,120,220,0.1)' : 'rgba(80,180,120,0.1)',
              border: f.type === 'image' ? '1px solid rgba(80,120,220,0.25)' : '1px solid rgba(80,180,120,0.25)',
              fontSize: 11.5, color: 'var(--color-text-secondary)',
              maxWidth: 220,
            }}>
              {f.type === 'image' ? (
                f.dataUrl ? (
                  <img src={f.dataUrl} alt={f.name} style={{ width: 16, height: 16, borderRadius: 3, objectFit: 'cover', flexShrink: 0 }} />
                ) : (
                  <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="rgba(100,140,255,0.8)" strokeWidth="1.8" style={{ flexShrink: 0 }}>
                    <rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="8.5" cy="8.5" r="1.5"/>
                    <polyline points="21 15 16 10 5 21"/>
                  </svg>
                )
              ) : (
                <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="rgba(100,200,140,0.8)" strokeWidth="1.8" style={{ flexShrink: 0 }}>
                  <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/>
                </svg>
              )}
              <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', maxWidth: 140 }}>{f.name}</span>
              <span style={{ color: 'var(--color-text-tertiary)', flexShrink: 0 }}>{formatSize(f.size)}</span>
              <button
                onClick={() => removeAttachedFile(f.id)}
                style={{ width: 14, height: 14, borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--color-text-tertiary)', flexShrink: 0, transition: 'color 120ms' }}
                onMouseEnter={e => (e.currentTarget.style.color = 'var(--color-error)')}
                onMouseLeave={e => (e.currentTarget.style.color = 'var(--color-text-tertiary)')}
              >
                <svg width="8" height="8" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
                  <line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/>
                </svg>
              </button>
            </div>
          ))}
        </div>
      )}

      {/* Main composer area */}
      <div style={{
        background: 'var(--color-surface)',
        border: `1px solid ${dragOver ? 'var(--color-accent)' : focused ? 'var(--color-accent)' : 'var(--color-border)'}`,
        borderRadius: 12,
        boxShadow: focused ? '0 0 0 3px var(--color-accent-soft)' : dragOver ? '0 0 0 3px var(--color-accent-soft)' : '0 1px 3px rgba(0,0,0,0.12)',
        display: 'flex', alignItems: 'flex-end', gap: 8,
        padding: '10px 12px 10px 16px',
        transition: 'border-color 200ms, box-shadow 200ms',
      }}>
        {/* Upload button */}
        {!isStreaming && (
          <button
            onClick={handlePickFiles}
            title="上传文件"
            style={{
              width: 30, height: 30, borderRadius: 7,
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              color: 'var(--color-text-tertiary)',
              background: 'transparent',
              border: 'none',
              transition: 'all 150ms', flexShrink: 0,
            }}
            onMouseEnter={e => { e.currentTarget.style.background = 'var(--color-surface-raised)'; e.currentTarget.style.color = 'var(--color-text-primary)' }}
            onMouseLeave={e => { e.currentTarget.style.background = 'transparent'; e.currentTarget.style.color = 'var(--color-text-tertiary)' }}
          >
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9">
              <path d="M21.44 11.05l-9.19 9.19a6 6 0 0 1-8.49-8.49l9.19-9.19a4 4 0 0 1 5.66 5.66l-9.2 9.19a2 2 0 0 1-2.83-2.83l8.49-8.48"/>
            </svg>
          </button>
        )}

        <textarea
          ref={taRef}
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); onSend() } }}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          placeholder="输入消息，按 Enter 发送，Shift+Enter 换行…"
          disabled={isStreaming}
          rows={1}
          style={{
            flex: 1, resize: 'none', background: 'transparent',
            border: 'none', outline: 'none', color: 'var(--color-text-primary)',
            fontSize: 14, lineHeight: 1.6, maxHeight: 200, overflowY: 'auto',
            fontFamily: 'var(--font-ui)', padding: '4px 0',
          }}
        />

        {/* Add skill button */}
        {!isStreaming && (
          <button
            onClick={() => setSkillCreating(true)}
            title="创建技能"
            style={{
              width: 32, height: 32, borderRadius: 8,
              background: 'var(--color-surface-raised)',
              border: '1px solid var(--color-border)',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              color: 'var(--color-text-tertiary)', flexShrink: 0,
              transition: 'all 150ms',
            }}
            onMouseEnter={e => { e.currentTarget.style.borderColor = 'var(--color-accent)'; e.currentTarget.style.color = 'var(--color-accent)' }}
            onMouseLeave={e => { e.currentTarget.style.borderColor = 'var(--color-border)'; e.currentTarget.style.color = 'var(--color-text-tertiary)' }}
          >
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2">
              <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/>
              <line x1="12" y1="9" x2="12" y2="17"/><line x1="9" y1="12" x2="15" y2="12"/>
            </svg>
          </button>
        )}

        <div style={{ display: 'flex', alignItems: 'center', gap: 4, flexShrink: 0 }}>
          {isStreaming ? (
            <button
              onClick={onStop}
              title="停止生成"
              style={{
                width: 32, height: 32, borderRadius: 8,
                background: 'var(--color-surface-raised)',
                border: '1px solid var(--color-border)',
                color: 'var(--color-error)',
                display: 'flex', alignItems: 'center', justifyContent: 'center',
                transition: 'all 150ms',
              }}
              onMouseEnter={e => { e.currentTarget.style.background = 'var(--color-error)'; e.currentTarget.style.color = '#fff'; e.currentTarget.style.borderColor = 'var(--color-error)' }}
              onMouseLeave={e => { e.currentTarget.style.background = 'var(--color-surface-raised)'; e.currentTarget.style.color = 'var(--color-error)'; e.currentTarget.style.borderColor = 'var(--color-border)' }}
            >
              <div style={{ width: 10, height: 10, background: 'currentColor', borderRadius: 2 }} />
            </button>
          ) : (
            <button
              onClick={onSend}
              disabled={!input.trim() && attachedFiles.length === 0}
              title="发送 (Enter)"
              style={{
                width: 32, height: 32, borderRadius: 8,
                background: 'var(--color-accent)',
                color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center',
                opacity: (input.trim() || attachedFiles.length > 0) ? 1 : 0.3,
                transition: 'opacity 150ms, background 150ms, transform 100ms',
              }}
              onMouseEnter={e => { if (input.trim() || attachedFiles.length > 0) e.currentTarget.style.background = 'var(--color-accent-hover)' }}
              onMouseLeave={e => (e.currentTarget.style.background = 'var(--color-accent)')}
              onMouseDown={e => { if (input.trim() || attachedFiles.length > 0) (e.currentTarget as HTMLElement).style.transform = 'scale(0.93)' }}
              onMouseUp={e => { (e.currentTarget as HTMLElement).style.transform = 'scale(1)' }}
            >
              <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
                <line x1="22" y1="2" x2="11" y2="13"/>
                <polygon points="22 2 15 22 11 13 2 9 22 2"/>
              </svg>
            </button>
          )}
        </div>
      </div>

      {/* Drag hint */}
      {dragOver && (
        <div style={{
          textAlign: 'center', padding: '10px',
          borderRadius: 10, border: '2px dashed var(--color-accent)',
          background: 'var(--color-accent-soft)',
          fontSize: 13, color: 'var(--color-accent)',
        }}>
          释放以上传文件
        </div>
      )}
    </div>
  )
}

// ─── Log panel ────────────────────────────────────────────────────────────────
function LogPanel() {
  const { logs, clearLogs } = useStore()

  return (
    <div style={{
      borderTop: '1px solid var(--color-border-subtle)',
      background: 'var(--color-surface)',
      maxHeight: 180, display: 'flex', flexDirection: 'column', flexShrink: 0,
    }}>
      <div style={{
        display: 'flex', alignItems: 'center', justifyContent: 'space-between',
        padding: '8px 16px', borderBottom: '1px solid var(--color-border-subtle)',
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" style={{ color: 'var(--color-text-tertiary)' }}>
            <polyline points="4 17 10 11 4 5"/><line x1="12" y1="19" x2="20" y2="19"/>
          </svg>
          <span style={{ fontSize: 11, fontWeight: 600, color: 'var(--color-text-tertiary)', letterSpacing: '0.06em', textTransform: 'uppercase' }}>
            系统日志
          </span>
          <span style={{ fontSize: 11, color: 'var(--color-text-tertiary)' }}>({logs.length})</span>
        </div>
        <div style={{ display: 'flex', gap: 12 }}>
          <button onClick={() => navigator.clipboard.writeText(logs.map(l => `[${l.level}] ${l.text}`).join('\n'))}
            style={{ fontSize: 11, color: 'var(--color-text-tertiary)', cursor: 'pointer', transition: 'color 120ms', letterSpacing: '0.02em' }}
            onMouseEnter={e => (e.currentTarget.style.color = 'var(--color-text-primary)')}
            onMouseLeave={e => (e.currentTarget.style.color = 'var(--color-text-tertiary)')}
          >复制</button>
          <button onClick={clearLogs}
            style={{ fontSize: 11, color: 'var(--color-text-tertiary)', cursor: 'pointer', transition: 'color 120ms', letterSpacing: '0.02em' }}
            onMouseEnter={e => (e.currentTarget.style.color = 'var(--color-error)')}
            onMouseLeave={e => (e.currentTarget.style.color = 'var(--color-text-tertiary)')}
          >清空</button>
        </div>
      </div>

      <div style={{ flex: 1, overflowY: 'auto', padding: '8px 16px' }}>
        {logs.length === 0 && (
          <p style={{ fontSize: 11, color: 'var(--color-text-tertiary)', fontStyle: 'italic', margin: 0 }}>暂无日志</p>
        )}
        {logs.map((l) => (
          <div key={l.id} style={{ display: 'flex', alignItems: 'flex-start', gap: 8, fontSize: 11.5, fontFamily: 'var(--font-mono)', paddingBottom: 3 }}>
            <span style={{ color: 'var(--color-text-tertiary)', flexShrink: 0 }}>{new Date(l.timestamp).toLocaleTimeString()}</span>
            <span style={{
              padding: '0.5px 5px', borderRadius: 3, fontSize: 10, fontWeight: 700,
              background: l.level === 'error' ? 'rgba(212,78,78,0.12)' : l.level === 'warning' ? 'rgba(196,138,42,0.12)' : 'var(--color-surface-raised)',
              color: l.level === 'error' ? 'var(--color-error)' : l.level === 'warning' ? 'var(--color-warning)' : 'var(--color-text-tertiary)',
              flexShrink: 0, letterSpacing: '0.03em',
            }}>{l.level}</span>
            <span style={{
              color: l.level === 'error' ? 'var(--color-error)' : l.level === 'warning' ? 'var(--color-warning)' : 'var(--color-text-secondary)',
              wordBreak: 'break-all',
            }}>{l.text}</span>
          </div>
        ))}
      </div>
    </div>
  )
}

// ─── Main ChatPane ───────────────────────────────────────────────────────────

const SKILL_SYSTEM_PROMPT = `[SYSTEM INSTRUCTION]
You are a skill definition generator. The user will either describe a new skill, or paste an existing skill definition from another AI agent (Claude Code, OpenClaw, GPTs, or any format). You must detect which mode it is and respond accordingly.

Your ONLY response must be a valid JSON object inside a markdown code block, like this:

\`\`\`json
{
  "name": "skill-name",
  "description": "one-sentence description",
  "instruction": "## Role\nYou are an expert...\n\n## Instructions\n1. Step one...\n2. Step two...",
  "tags": ["tag1", "tag2"],
  "triggers": [{"keyword": "keyword", "field": "content"}],
  "priority": 10,
  "hidden": false
}
\`\`\`

Rules:
- "name": lowercase alphanumeric + hyphens only (1-40 chars); spaces become hyphens, special chars removed
- "description": concise human-readable description (max 120 chars)
- "instruction": full SKILL.md markdown with ## Role and ## Instructions sections
  - If the pasted content contains YAML frontmatter (---...---), extract the body after the frontmatter as the instruction
  - Preserve the original skill instructions verbatim, only reformat if needed
- "tags": 2-5 relevant tags extracted from the skill content
- "triggers": array of {keyword, field} objects, field is "content" | "tags" | "any"
  - Extract keywords from the skill name/description: 1-3 short English or Chinese keywords
  - Example: skill about code review → [{"keyword": "review", "field": "content"}, {"keyword": "bug", "field": "content"}]
- "priority": integer between 1-100 (higher = matched first)
- "hidden": always false unless the skill is internal-only

Mode detection:
- If user describes what they want ("帮我创建一个..." / "I want a skill that..."): generate from scratch
- If user pastes existing skill content with YAML frontmatter (---...---): extract name/description from frontmatter, body as instruction
- If user pastes existing skill content (markdown, JSON, or free text): convert/adapt to Maoqiu format, preserving original intent
- When converting, preserve the original instructions as much as possible, just reformat into ## Role + ## Instructions structure

Do NOT include any text before or after the code block. Respond with ONLY the code block.`

function parseSkillFromContent(content: string): SkillData | null {
  const match = content.match(/```json\s*([\s\S]+?)\s*```/)
  if (!match) return null
  try {
    const parsed = JSON.parse(match[1].trim())
    if (!parsed.name || !parsed.description || !parsed.instruction) return null
    return {
      name: String(parsed.name).trim(),
      description: String(parsed.description).trim().slice(0, 120),
      instruction: String(parsed.instruction).trim(),
      tags: Array.isArray(parsed.tags) ? parsed.tags.map(String) : [],
      triggers: Array.isArray(parsed.triggers) ? parsed.triggers : [],
      priority: typeof parsed.priority === 'number' ? parsed.priority : 10,
      hidden: Boolean(parsed.hidden),
    }
  } catch { return null }
}

export default function ChatPane() {
  const { conversations, activeId, isStreaming, currentContent, systemMessages, logPanelOpen, attachedFiles, clearAttachedFiles, skillCreating, setSkillCreating, patchMessage } = useStore()
  const [input, setInput] = useState('')
  const [importOpen, setImportOpen] = useState(false)
  const taRef = useRef<HTMLTextAreaElement>(null)
  const listRef = useRef<HTMLDivElement>(null)
  const anchorRef = useRef<HTMLDivElement>(null)
  const [autoScroll, setAutoScroll] = useState(true)

  const conv = conversations.find((c) => c.id === activeId)
  const msgs = conv?.messages ?? []

  // Auto-scroll
  useEffect(() => {
    if (autoScroll && anchorRef.current) {
      anchorRef.current.scrollIntoView({ behavior: 'smooth', block: 'end' })
    }
  }, [msgs, currentContent, autoScroll])

  // Textarea resize
  useEffect(() => {
    const ta = taRef.current
    if (!ta) return
    ta.style.height = 'auto'
    ta.style.height = Math.min(ta.scrollHeight, 200) + 'px'
  }, [input])

  const onScroll = useCallback(() => {
    const el = listRef.current
    if (!el) return
    setAutoScroll(el.scrollHeight - el.scrollTop - el.clientHeight < 80)
  }, [])

  // Watch streaming end → parse skill JSON into skillSaveable
  useEffect(() => {
    if (isStreaming) return
    const { conversations: convs, activeId: aId, patchMessage: patch } = useStore.getState()
    if (!aId) return
    const conv = convs.find((c) => c.id === aId)
    if (!conv) return
    const last = conv.messages[conv.messages.length - 1]
    if (last?.role === 'assistant' && last.content && !last.skillSaveable) {
      const parsed = parseSkillFromContent(last.content)
      if (parsed) {
        patch(aId, last.id, { skillSaveable: parsed })
      }
    }
  }, [isStreaming])

  const handleSkillSubmit = useCallback(async (description: string) => {
    if (isStreaming) return
    setSkillCreating(false)

    let convId = activeId
    if (!convId) {
      convId = crypto.randomUUID()
      const nc: Conversation = {
        id: convId, title: `[创建技能] ${description.slice(0, 30)}`,
        messages: [], createdAt: Date.now(), updatedAt: Date.now(),
      }
      useStore.getState().addConversation(nc)
      useStore.getState().setActiveId(convId)
    }

    const um: Message = { id: crypto.randomUUID(), role: 'user', content: description, timestamp: Date.now() }
    const am: Message = { id: crypto.randomUUID(), role: 'assistant', content: '', timestamp: Date.now() }
    useStore.getState().appendMessage(convId, um)
    useStore.getState().appendMessage(convId, am)
    window.electronAPI.saveConversations(useStore.getState().conversations)

    useStore.getState().setStreaming(true)
    useStore.getState().clearCurrentContent()
    setAutoScroll(true)
    window.electronAPI.sendMessage(`${SKILL_SYSTEM_PROMPT}\n\n## User Request\n${description}`)
  }, [isStreaming, activeId, setSkillCreating])

  const send = useCallback(async () => {
    const text = input.trim()
    if (!text || isStreaming) return

    // Read all attachment contents before sending
    const filesWithContent = await Promise.all(
      attachedFiles.map(async (f) => {
        if (f.content !== undefined || f.dataUrl !== undefined) return f
        try {
          return await window.electronAPI.readFileContent(f)
        } catch {
          return f
        }
      }),
    )

    // Build display content for user message
    let displayContent = text
    if (filesWithContent.length > 0) {
      const fileList = filesWithContent.map((f) => `• ${f.name} (${f.type === 'image' ? '图片' : '文本'}, ${f.size} bytes)`).join('\n')
      displayContent = `${text}\n\n[上传了 ${filesWithContent.length} 个文件]\n${fileList}`
    }

    let convId = activeId
    if (!convId) {
      convId = crypto.randomUUID()
      const nc: Conversation = { id: convId, title: text.slice(0, 38), messages: [], createdAt: Date.now(), updatedAt: Date.now() }
      useStore.getState().addConversation(nc)
      useStore.getState().setActiveId(convId)
    }

    const um: Message = { id: crypto.randomUUID(), role: 'user', content: displayContent, timestamp: Date.now(), attachments: filesWithContent }
    const am: Message = { id: crypto.randomUUID(), role: 'assistant', content: '', timestamp: Date.now() }
    useStore.getState().appendMessage(convId, um)
    useStore.getState().appendMessage(convId, am)
    window.electronAPI.saveConversations(useStore.getState().conversations)

    setInput('')
    clearAttachedFiles()
    useStore.getState().setStreaming(true)
    useStore.getState().clearCurrentContent()
    setAutoScroll(true)
    window.electronAPI.sendMessage(text, filesWithContent)
  }, [input, isStreaming, activeId, attachedFiles, clearAttachedFiles])

  return (
    <div style={{ flex: 1, display: 'flex', flexDirection: 'column', overflow: 'hidden', background: 'var(--color-canvas)' }}>
      <ChatHeader />

      {/* Skill creation form */}
      {skillCreating && (
        <div style={{ maxWidth: 'var(--content-max)', margin: '0 auto', width: '100%', padding: '16px 0 0' }}>
          <SkillCreateForm onSubmit={handleSkillSubmit} onCancel={() => setSkillCreating(false)} onImportGithub={() => setImportOpen(true)} />
        </div>
      )}

      {/* GitHub Import Modal */}
      {importOpen && <GitHubImportModal onClose={() => setImportOpen(false)} />}

      {/* Scrollable area */}
      <div ref={listRef} onScroll={onScroll} style={{ flex: 1, overflowY: 'auto' }}>
        <div style={{ maxWidth: 'var(--content-max)', margin: '0 auto', padding: '28px 0 20px' }}>

          {/* Empty state */}
          {msgs.length === 0 && !isStreaming && (
            <div style={{ paddingTop: 64, display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
              <div style={{
                width: 52, height: 52, borderRadius: 14, marginBottom: 18,
                background: 'var(--color-surface-raised)',
                border: '1px solid var(--color-border)',
                display: 'flex', alignItems: 'center', justifyContent: 'center',
                boxShadow: '0 2px 12px rgba(0,0,0,0.18)',
              }}>
                <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="var(--color-text-tertiary)" strokeWidth="1.6">
                  <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/>
                </svg>
              </div>
              <h1 style={{ fontSize: 20, fontWeight: 600, color: 'var(--color-text-primary)', marginBottom: 6, letterSpacing: '-0.4px' }}>
                开始新对话
              </h1>
              <p style={{ fontSize: 13.5, color: 'var(--color-text-tertiary)', marginBottom: 28 }}>
                向 Claude 提问，或选择一个话题开始
              </p>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8, width: '100%', maxWidth: 400 }}>
                {SUGGESTIONS.map((s) => (
                  <button
                    key={s}
                    onClick={() => setInput(s)}
                    style={{
                      textAlign: 'left', padding: '11px 16px', borderRadius: 9,
                      background: 'var(--color-surface)',
                      border: '1px solid var(--color-border-subtle)',
                      color: 'var(--color-text-secondary)', fontSize: 13, cursor: 'pointer',
                      transition: 'all 150ms',
                    }}
                    onMouseEnter={e => { e.currentTarget.style.borderColor = 'var(--color-accent)'; e.currentTarget.style.color = 'var(--color-text-primary)'; e.currentTarget.style.background = 'var(--color-accent-soft)' }}
                    onMouseLeave={e => { e.currentTarget.style.borderColor = 'var(--color-border-subtle)'; e.currentTarget.style.color = 'var(--color-text-secondary)'; e.currentTarget.style.background = 'var(--color-surface)' }}
                  >
                    {s}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* System messages */}
          {systemMessages.map((msg) => (
            <SystemMessageCard key={msg.id} msg={msg} />
          ))}

          {/* Messages */}
          {msgs.map((msg) => (
            <MessageItem key={msg.id} msg={msg} />
          ))}

          {/* Streaming */}
          {isStreaming && currentContent && (
            <MessageItem msg={{ id: '__stream__', role: 'assistant', content: currentContent, timestamp: Date.now() }} streaming />
          )}

          <div ref={anchorRef} style={{ height: 6 }} />
        </div>
      </div>

      {/* Log panel */}
      {logPanelOpen && <LogPanel />}

      {/* Input */}
      <div style={{ padding: '10px 24px 22px', flexShrink: 0, background: 'var(--color-canvas)' }}>
        <div style={{ maxWidth: 'var(--content-max)', margin: '0 auto' }}>
          <Composer
            input={input} setInput={setInput} onSend={send}
            onStop={() => window.electronAPI.cancelMessage()}
            isStreaming={isStreaming} taRef={taRef}
          />
        </div>
      </div>

      <style>{`
        @keyframes pulse { 0%,100%{opacity:1} 50%{opacity:0.3} }
        @keyframes blink { 0%,100%{opacity:1} 50%{opacity:0} }
        .msg-content p { margin-bottom: 10px; }
        .msg-content p:last-child { margin-bottom: 0; }
        .msg-content h1 { font-size:16px; font-weight:600; margin:16px 0 8px; color:var(--color-text-primary); }
        .msg-content h2 { font-size:15px; font-weight:600; margin:14px 0 6px; }
        .msg-content h3 { font-size:14px; font-weight:600; margin:12px 0 4px; }
        .msg-content pre {
          background: var(--color-surface-raised);
          border: 1px solid var(--color-border-subtle);
          border-radius: 8px;
          padding: 14px 16px;
          margin: 10px 0;
          overflow-x: auto;
          font-family: var(--font-mono);
          font-size: 12.5px;
          line-height: 1.65;
        }
        .msg-content code {
          font-family: var(--font-mono);
          font-size: 0.88em;
          background: var(--color-surface-raised);
          padding: 1.5px 5px;
          border-radius: 4px;
          border: 1px solid var(--color-border-subtle);
        }
        .msg-content pre code { background: none; padding: 0; border: none; }
        .msg-content blockquote {
          border-left: 2.5px solid var(--color-border);
          padding-left: 14px;
          color: var(--color-text-secondary);
          margin: 10px 0;
          font-size: 0.97em;
        }
        .msg-content li { margin: 3px 0 3px 18px; list-style: decimal; }
        .msg-content ul li { list-style: disc; }
        .msg-content a { color: var(--color-accent); textDecoration: none }
        .msg-content a:hover { textDecoration: underline }
        .msg-content strong { font-weight: 600; }
        .msg-content em { font-style: italic; }
        .cursor-blink { display:inline-block; width:2px; height:1.1em; background:var(--color-accent); vertical-align:text-bottom; animation:blink 1s step-end infinite; }
        .math-inline { font-family: var(--font-mono); font-size: 0.95em; color: var(--color-accent); padding: 0 2px; }
        .math-block { font-family: var(--font-mono); font-size: 13px; color: var(--color-accent); padding: 8px 12px; background: var(--color-surface-raised); border: 1px solid var(--color-border-subtle); border-radius: 8px; margin: 8px 0; text-align: center; }
      `}</style>
    </div>
  )
}
