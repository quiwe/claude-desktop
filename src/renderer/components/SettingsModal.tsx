import { useState, useEffect } from 'react'
import { useStore } from '../store/appStore'
import type { Settings, LocalProviderConfig } from '../types'

const DEFAULTS: Settings = {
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

const PROVIDER_OPTIONS = [
  { value: 'ollama', label: 'Ollama', hint: '本地运行 Ollama 服务' },
  { value: 'lmstudio', label: 'LM Studio', hint: 'LM Studio 内置 Local Server' },
  { value: 'openai-compatible', label: 'OpenAI 兼容', hint: '其他 OpenAI 兼容服务' },
]

export default function SettingsModal() {
  const { settings, setSettings, settingsOpen, setSettingsOpen, setLocalConnectionStatus } = useStore()
  const [form, setForm] = useState<Settings>(DEFAULTS)
  const [pathStatus, setPathStatus] = useState('')
  const [pathType, setPathType] = useState<'ok' | 'err' | ''>('')
  const [saving, setSaving] = useState(false)
  const [connTesting, setConnTesting] = useState(false)
  const [connResult, setConnResult] = useState<{ ok: boolean; error?: string } | null>(null)
  const [detecting, setDetecting] = useState(false)
  const [detectError, setDetectError] = useState('')

  useEffect(() => {
    if (settings && Object.keys(settings).length > 0) {
      setForm(settings)
    }
  }, [settings])

  // All hooks BEFORE any early returns
  if (!settingsOpen) return null
  if (!settings || Object.keys(settings).length === 0) return null

  const save = async () => {
    setSaving(true)
    try {
      const updated = await window.electronAPI.setSettings(form)
      setSettings(updated as Settings)
      setSettingsOpen(false)
    } catch (e) { console.error(e) }
    setSaving(false)
  }

  const checkPath = async () => {
    setPathStatus('检查中…')
    setPathType('')
    const r = await window.electronAPI.checkCliPath(form.claudeCliPath)
    if (r.found) { setPathStatus(`已找到 ${r.version}`); setPathType('ok') }
    else { setPathStatus('未找到'); setPathType('err') }
  }

  const listLocalModels = async () => {
    setDetecting(true)
    setDetectError('')
    const r = await window.electronAPI.listLocalModels(form.localProvider)
    if (!r.ok && r.error) {
      setDetectError(r.error)
    } else if (r.models && r.models.length > 0) {
      setForm((f) => ({ ...f, localProvider: { ...f.localProvider, model: r.models![0] } }))
    } else if (r.models && r.models.length === 0) {
      const msg = form.localProvider.id === 'lmstudio'
        ? '服务器已连接，但未加载任何模型。请在 LM Studio 中加载模型后重试。'
        : form.localProvider.id === 'ollama'
        ? '服务器已连接，但未检测到模型。请确保 Ollama 已拉取模型（ollama pull xxx）后重试。'
        : '服务器已连接，但未检测到可用模型。'
      setDetectError(msg)
    } else {
      setDetectError('获取模型列表失败，请检查服务是否正常运行')
    }
    setDetecting(false)
  }

  const testLocalConnection = async () => {
    setConnTesting(true)
    setConnResult(null)
    const r = await window.electronAPI.testLocalConnection(form.localProvider)
    setConnResult(r)
    if (r.ok) {
      setLocalConnectionStatus('connected')
    } else {
      setLocalConnectionStatus('error')
    }
    setConnTesting(false)
  }

  const fieldStyle = { display: 'flex', flexDirection: 'column' as const, gap: 6 }
  const labelStyle = { fontSize: 13, fontWeight: 500, color: 'var(--color-text-secondary)' }
  const inputStyle = {
    width: '100%', padding: '8px 12px', borderRadius: 'var(--radius-sm)',
    background: 'var(--color-surface-raised)', border: '1px solid var(--color-border)',
    color: 'var(--color-text-primary)', fontSize: 13, outline: 'none', fontFamily: 'var(--font-ui)',
    transition: 'border-color 150ms',
  }
  const hintStyle = { fontSize: 11.5, color: 'var(--color-text-tertiary)' }
  const sectionTitle = {
    fontSize: 11, fontWeight: 700, letterSpacing: '0.07em', textTransform: 'uppercase' as const,
    color: 'var(--color-text-tertiary)', marginBottom: 12,
  }
  const rowStyle = { display: 'flex', flexDirection: 'column' as const, gap: 14 }

  const lp = form.localProvider
  const currentProviderLabel = PROVIDER_OPTIONS.find(p => p.value === lp.id)?.label || lp.id

  return (
    <div
      style={{ position: 'fixed', inset: 0, zIndex: 50, display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'rgba(0,0,0,0.55)', backdropFilter: 'blur(4px)' }}
      onClick={() => setSettingsOpen(false)}
    >
      <div
        style={{ width: '100%', maxWidth: 520, background: 'var(--color-surface)', border: '1px solid var(--color-border)', borderRadius: 'var(--radius-lg)', overflow: 'hidden', boxShadow: '0 20px 60px rgba(0,0,0,0.5)', maxHeight: '85vh', display: 'flex', flexDirection: 'column' }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '16px 20px', borderBottom: '1px solid var(--color-border-subtle)', flexShrink: 0 }}>
          <span style={{ fontSize: 15, fontWeight: 600, color: 'var(--color-text-primary)' }}>设置</span>
          <button
            onClick={() => setSettingsOpen(false)}
            style={{ width: 28, height: 28, borderRadius: 'var(--radius-sm)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--color-text-tertiary)', transition: 'all 150ms' }}
            onMouseEnter={e => { e.currentTarget.style.background = 'var(--color-surface-raised)'; e.currentTarget.style.color = 'var(--color-text-primary)' }}
            onMouseLeave={e => { e.currentTarget.style.background = 'transparent'; e.currentTarget.style.color = 'var(--color-text-tertiary)' }}
          >
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2">
              <line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/>
            </svg>
          </button>
        </div>

        {/* Body */}
        <div style={{ padding: '20px 20px', overflowY: 'auto', flex: 1, display: 'flex', flexDirection: 'column', gap: 28 }}>

          {/* ── Local Model Settings ── */}
          <section>
            <div style={sectionTitle}>本地模型</div>
            <div style={rowStyle}>

              {/* Enable toggle */}
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <label style={{ display: 'flex', alignItems: 'center', gap: 8, cursor: 'pointer' }}>
                  <input
                    type="checkbox"
                    checked={lp.enabled}
                    onChange={(e) => setForm((f) => ({ ...f, localProvider: { ...f.localProvider, enabled: e.target.checked } }))}
                    style={{ width: 15, height: 15, accentColor: 'var(--color-accent)', cursor: 'pointer' }}
                  />
                  <span style={{ fontSize: 13, fontWeight: 500, color: 'var(--color-text-primary)' }}>启用本地模型</span>
                </label>
              </div>

              {/* Provider */}
              <div style={fieldStyle}>
                <label style={labelStyle}>Provider</label>
                <select
                  value={lp.id}
                  onChange={(e) => {
                    const id = e.target.value as 'ollama' | 'lmstudio' | 'openai-compatible'
                    const defaults: Record<string, string> = {
                      'ollama': 'http://127.0.0.1:11434',
                      'lmstudio': 'http://localhost:1234/v1',
                      'openai-compatible': 'http://localhost:8080/v1',
                    }
                    setForm((f) => ({ ...f, localProvider: { ...f.localProvider, id, baseUrl: defaults[id] } }))
                  }}
                  style={{ ...inputStyle, cursor: 'pointer' }}
                >
                  {PROVIDER_OPTIONS.map((p) => (
                    <option key={p.value} value={p.value}>{p.label} — {p.hint}</option>
                  ))}
                </select>
              </div>

              {/* Base URL */}
              <div style={fieldStyle}>
                <label style={labelStyle}>Base URL</label>
                <input
                  value={lp.baseUrl}
                  onChange={(e) => setForm((f) => ({ ...f, localProvider: { ...f.localProvider, baseUrl: e.target.value } }))}
                  onFocus={e => (e.currentTarget.style.borderColor = 'var(--color-accent)')}
                  onBlur={e => (e.currentTarget.style.borderColor = 'var(--color-border)')}
                  placeholder="http://127.0.0.1:11434"
                  style={{ ...inputStyle, fontFamily: 'var(--font-mono)', fontSize: 12 }}
                />
              </div>

              {/* API Key (optional) */}
              {lp.id !== 'ollama' && (
                <div style={fieldStyle}>
                  <label style={labelStyle}>API Key（可选）</label>
                  <input
                    type="password"
                    value={lp.apiKey}
                    onChange={(e) => setForm((f) => ({ ...f, localProvider: { ...f.localProvider, apiKey: e.target.value } }))}
                    onFocus={e => (e.currentTarget.style.borderColor = 'var(--color-accent)')}
                    onBlur={e => (e.currentTarget.style.borderColor = 'var(--color-border)')}
                    placeholder="Bearer Token（LM Studio 通常为空）"
                    style={{ ...inputStyle, fontFamily: 'var(--font-mono)', fontSize: 12 }}
                  />
                </div>
              )}

              {/* Model */}
              <div style={fieldStyle}>
                <label style={labelStyle}>模型名称</label>
                <div style={{ display: 'flex', gap: 8 }}>
                  <input
                    value={lp.model}
                    onChange={(e) => setForm((f) => ({ ...f, localProvider: { ...f.localProvider, model: e.target.value } }))}
                    onFocus={e => (e.currentTarget.style.borderColor = 'var(--color-accent)')}
                    onBlur={e => (e.currentTarget.style.borderColor = 'var(--color-border)')}
                    placeholder="如：qwen3.5-9b-uncensored-hauhaucs-aggressive"
                    style={{ ...inputStyle, fontFamily: 'var(--font-mono)', fontSize: 12, flex: 1 }}
                  />
                  <button
                    onClick={listLocalModels}
                    disabled={detecting}
                    title="从本地服务获取已加载的模型列表"
                    style={{ padding: '0 12px', borderRadius: 'var(--radius-sm)', background: 'var(--color-surface-raised)', border: '1px solid var(--color-border)', color: 'var(--color-text-secondary)', fontSize: 12, cursor: 'pointer', opacity: detecting ? 0.6 : 1, transition: 'opacity 150ms', height: 36, whiteSpace: 'nowrap' }}
                    onMouseEnter={e => { e.currentTarget.style.borderColor = 'var(--color-accent)'; e.currentTarget.style.color = 'var(--color-text-primary)' }}
                    onMouseLeave={e => { e.currentTarget.style.borderColor = 'var(--color-border)'; e.currentTarget.style.color = 'var(--color-text-secondary)' }}
                  >
                    {detecting ? '…' : '加载模型'}
                  </button>
                </div>
                {detectError && <span style={{ ...hintStyle, color: 'var(--color-error)' }}>{detectError}</span>}
                {!detectError && lp.model && <span style={{ ...hintStyle, color: 'var(--color-success)' }}>{lp.model}</span>}
              </div>

              {/* Test connection */}
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <button
                  onClick={testLocalConnection}
                  disabled={connTesting}
                  style={{ padding: '7px 16px', borderRadius: 'var(--radius-sm)', background: lp.enabled ? 'var(--color-accent)' : 'var(--color-surface-raised)', border: '1px solid', borderColor: lp.enabled ? 'var(--color-accent)' : 'var(--color-border)', color: lp.enabled ? '#fff' : 'var(--color-text-tertiary)', fontSize: 13, cursor: 'pointer', opacity: connTesting ? 0.6 : 1, transition: 'all 150ms' }}
                >
                  {connTesting ? '连接中…' : '检测连接'}
                </button>
                {connResult && (
                  <span style={{ fontSize: 12, color: connResult.ok ? 'var(--color-success)' : 'var(--color-error)', fontWeight: connResult.ok ? 600 : 400 }}>
                    {connResult.ok ? `✓ 已连接 ${currentProviderLabel}` : `✗ ${connResult.error}`}
                  </span>
                )}
              </div>
            </div>
          </section>

          {/* ── Divider ── */}
          <div style={{ borderTop: '1px solid var(--color-border-subtle)', marginTop: 0 }} />

          {/* ── Claude CLI ── */}
          <section>
            <div style={sectionTitle}>Claude CLI</div>
            <div style={rowStyle}>
              <div style={fieldStyle}>
                <label style={labelStyle}>CLI 路径</label>
                <div style={{ display: 'flex', gap: 8 }}>
                  <input value={form.claudeCliPath} onChange={(e) => setForm((f) => ({ ...f, claudeCliPath: e.target.value }))}
                    onFocus={e => (e.currentTarget.style.borderColor = 'var(--color-accent)')}
                    onBlur={e => (e.currentTarget.style.borderColor = 'var(--color-border)')}
                    style={{ ...inputStyle, flex: 1 }} />
                  <button onClick={checkPath}
                    style={{ padding: '0 12px', borderRadius: 'var(--radius-sm)', background: 'var(--color-surface-raised)', border: '1px solid var(--color-border)', color: 'var(--color-text-secondary)', fontSize: 12, cursor: 'pointer', transition: 'all 150ms', height: 36, whiteSpace: 'nowrap' }}
                    onMouseEnter={e => { e.currentTarget.style.borderColor = 'var(--color-accent)'; e.currentTarget.style.color = 'var(--color-text-primary)' }}
                    onMouseLeave={e => { e.currentTarget.style.borderColor = 'var(--color-border)'; e.currentTarget.style.color = 'var(--color-text-secondary)' }}
                  >验证</button>
                </div>
                {pathStatus && <span style={{ ...hintStyle, color: pathType === 'ok' ? 'var(--color-success)' : pathType === 'err' ? 'var(--color-error)' : 'var(--color-text-tertiary)' }}>{pathStatus}</span>}
              </div>

              <div style={fieldStyle}>
                <label style={labelStyle}>API Key（可选）</label>
                <input type="password" value={form.apiKey} onChange={(e) => setForm((f) => ({ ...f, apiKey: e.target.value }))}
                  onFocus={e => (e.currentTarget.style.borderColor = 'var(--color-accent)')}
                  onBlur={e => (e.currentTarget.style.borderColor = 'var(--color-border)')}
                  placeholder="sk-ant-…" style={inputStyle} />
                <span style={hintStyle}>覆盖环境变量 ANTHROPIC_API_KEY</span>
              </div>

              <div style={fieldStyle}>
                <label style={labelStyle}>模型（可选）</label>
                <input value={form.model} onChange={(e) => setForm((f) => ({ ...f, model: e.target.value }))}
                  onFocus={e => (e.currentTarget.style.borderColor = 'var(--color-accent)')}
                  onBlur={e => (e.currentTarget.style.borderColor = 'var(--color-border)')}
                  placeholder="如：claude-opus-4-5 或 MiniMax-M2"
                  style={{ ...inputStyle, fontFamily: 'var(--font-mono)', fontSize: 12 }} />
                <span style={hintStyle}>MinMax / API 使用的模型名称</span>
              </div>

              <div style={fieldStyle}>
                <label style={labelStyle}>Env Config（JSON）</label>
                <textarea value={form.envConfig} onChange={(e) => setForm((f) => ({ ...f, envConfig: e.target.value }))}
                  rows={4} placeholder={'{\n  "env": {\n    "ANTHROPIC_BASE_URL": "...",\n    "ANTHROPIC_AUTH_TOKEN": "..."\n  }\n}'}
                  spellCheck={false}
                  style={{ ...inputStyle, fontFamily: 'var(--font-mono)', fontSize: 12, resize: 'vertical', lineHeight: 1.5 }} />
                <span style={hintStyle}>粘贴 JSON 以覆盖环境变量（如 MinMax API）</span>
              </div>

              <div style={fieldStyle}>
                <label style={labelStyle}>系统提示词（System Prompt）</label>
                <textarea value={form.systemPrompt} onChange={(e) => setForm((f) => ({ ...f, systemPrompt: e.target.value }))}
                  rows={3} placeholder="你是一个专业、友好的 AI 助手..."
                  style={{ ...inputStyle, fontFamily: 'var(--font-ui)', fontSize: 13, resize: 'vertical', lineHeight: 1.5 }} />
                <span style={hintStyle}>为空则不发送系统提示词（Ollama / LM Studio 均支持）</span>
              </div>
            </div>
          </section>

          {/* ── Appearance ── */}
          <section>
            <div style={sectionTitle}>外观</div>
            <div style={rowStyle}>
              <div style={fieldStyle}>
                <label style={labelStyle}>主题</label>
                <select value={form.theme} onChange={(e) => setForm((f) => ({ ...f, theme: e.target.value as 'dark' | 'light' }))} style={{ ...inputStyle, cursor: 'pointer' }}>
                  <option value="dark">深色</option>
                  <option value="light">浅色</option>
                </select>
              </div>
              <div style={fieldStyle}>
                <label style={labelStyle}>字号 <span style={{ color: 'var(--color-accent)', fontWeight: 600 }}>{form.fontSize}px</span></label>
                <input type="range" min="12" max="20" value={form.fontSize}
                  onChange={(e) => setForm((f) => ({ ...f, fontSize: Number(e.target.value) }))}
                  style={{ accentColor: 'var(--color-accent)', cursor: 'pointer' }} />
                <div style={{ display: 'flex', justifyContent: 'space-between', ...hintStyle }}>
                  <span>12</span><span>20</span>
                </div>
              </div>
            </div>
          </section>
        </div>

        {/* Footer */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '14px 20px', borderTop: '1px solid var(--color-border-subtle)', background: 'var(--color-surface-raised)', flexShrink: 0 }}>
          <span style={{ fontSize: 11, color: 'var(--color-text-tertiary)', fontFamily: 'var(--font-mono)' }}>
            Maoqiu · v1.0.0
          </span>
          <div style={{ display: 'flex', gap: 8 }}>
            <button
              onClick={() => setSettingsOpen(false)}
              style={{ padding: '7px 16px', borderRadius: 'var(--radius-sm)', color: 'var(--color-text-secondary)', fontSize: 13, cursor: 'pointer', transition: 'all 150ms' }}
              onMouseEnter={e => { e.currentTarget.style.background = 'var(--color-surface)'; e.currentTarget.style.color = 'var(--color-text-primary)' }}
              onMouseLeave={e => { e.currentTarget.style.background = 'transparent'; e.currentTarget.style.color = 'var(--color-text-secondary)' }}
            >取消</button>
            <button onClick={save} disabled={saving}
              style={{ padding: '7px 18px', borderRadius: 'var(--radius-sm)', background: 'var(--color-accent)', color: '#fff', fontSize: 13, fontWeight: 500, cursor: 'pointer', opacity: saving ? 0.6 : 1, transition: 'opacity 150ms' }}>
              {saving ? '保存中…' : '保存'}
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
