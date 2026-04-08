import { useState } from 'react'
import { useStore } from '../store/appStore'
import type { Conversation } from '../types'
import Pet from './Pet'

function timeAgo(ts: number): string {
  const diff = Date.now() - ts
  if (diff < 60000) return '刚刚'
  if (diff < 3600000) return `${Math.floor(diff / 60000)} 分钟前`
  if (diff < 86400000) return `${Math.floor(diff / 3600000)} 小时前`
  return `${Math.floor(diff / 86400000)} 天前`
}

export default function Sidebar() {
  const { conversations, activeId, setActiveId, addConversation, deleteConversation, renameConversation, toggleLogPanel, logPanelOpen } = useStore()
  const [search, setSearch] = useState('')
  const [editingId, setEditingId] = useState<string | null>(null)
  const [editingTitle, setEditingTitle] = useState('')

  const filtered = conversations.filter((c) =>
    c.title.toLowerCase().includes(search.toLowerCase()),
  )

  const handleNew = () => {
    const conv: Conversation = {
      id: crypto.randomUUID(),
      title: '新对话',
      messages: [],
      createdAt: Date.now(),
      updatedAt: Date.now(),
    }
    addConversation(conv)
    setActiveId(conv.id)
  }

  const startRename = (c: Conversation, e: React.MouseEvent) => {
    e.stopPropagation()
    setEditingId(c.id)
    setEditingTitle(c.title)
  }

  const commitRename = () => {
    if (editingId && editingTitle.trim()) {
      renameConversation(editingId, editingTitle.trim())
      window.electronAPI.saveConversations(useStore.getState().conversations)
    }
    setEditingId(null)
    setEditingTitle('')
  }

  const handleDelete = (id: string, e: React.MouseEvent) => {
    e.stopPropagation()
    deleteConversation(id)
    window.electronAPI.saveConversations(useStore.getState().conversations)
  }

  return (
    <aside
      className="flex flex-col shrink-0"
      style={{
        width: 'var(--sidebar-w)',
        background: 'var(--color-surface)',
        borderRight: '1px solid var(--color-border-subtle)',
        height: '100%',
      }}
    >
      {/* Top */}
      <div style={{ padding: '42px 14px 0' }}>
        {/* Logo */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 9, marginBottom: 20 }}>
          <div style={{
            width: 30, height: 30, borderRadius: 8,
            background: 'linear-gradient(135deg, #2d7ff9 0%, #1a4fd4 100%)',
            display: 'flex', alignItems: 'flex-start', justifyContent: 'center',
            boxShadow: '0 2px 8px rgba(45,127,249,0.35)',
            fontSize: 11, fontWeight: 700,
            color: '#ffffff',
            fontFamily: 'var(--font-mono)',
            letterSpacing: '-0.3px',
            paddingTop: 6,
          }}>
            mc
          </div>
          <div>
            <div style={{ fontSize: 14, fontWeight: 600, color: 'var(--color-text-primary)', letterSpacing: '-0.2px', lineHeight: 1.2 }}>
              Maoqiu Claude
            </div>
            <div style={{ fontSize: 10.5, color: 'var(--color-text-tertiary)', letterSpacing: '0.01em' }}>
              AI Assistant
            </div>
          </div>
        </div>

        {/* New chat */}
        <button
          onClick={handleNew}
          style={{
            width: '100%', display: 'flex', alignItems: 'center', gap: 7,
            padding: '9px 12px', borderRadius: 9,
            background: 'var(--color-accent)',
            color: '#fff', fontSize: 13, fontWeight: 500,
            cursor: 'pointer', transition: 'all 150ms',
            letterSpacing: '-0.05px',
            boxShadow: '0 1px 4px rgba(45,127,249,0.3)',
          }}
          onMouseEnter={e => { e.currentTarget.style.background = 'var(--color-accent-hover)'; e.currentTarget.style.boxShadow = '0 2px 8px rgba(45,127,249,0.4)' }}
          onMouseLeave={e => { e.currentTarget.style.background = 'var(--color-accent)'; e.currentTarget.style.boxShadow = '0 1px 4px rgba(45,127,249,0.3)' }}
        >
          <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
            <line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/>
          </svg>
          新建对话
        </button>
      </div>

      {/* Search */}
      <div style={{ padding: '12px 14px 0' }}>
        <div style={{ position: 'relative' }}>
          <div style={{ position: 'absolute', left: 10, top: '50%', transform: 'translateY(-50%)', color: 'var(--color-text-tertiary)', pointerEvents: 'none', display: 'flex', alignItems: 'center' }}>
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2">
              <circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/>
            </svg>
          </div>
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="搜索对话"
            style={{
              width: '100%', padding: '7px 10px 7px 30px', borderRadius: 8,
              background: 'var(--color-surface-raised)',
              border: '1px solid var(--color-border-subtle)',
              color: 'var(--color-text-primary)', fontSize: 12.5,
              outline: 'none', transition: 'border-color 150ms', fontFamily: 'var(--font-ui)',
            }}
            onFocus={e => (e.currentTarget.style.borderColor = 'var(--color-accent)')}
            onBlur={e => (e.currentTarget.style.borderColor = 'var(--color-border-subtle)')}
          />
        </div>
      </div>

      {/* Conversation list */}
      <div style={{ flex: 1, overflowY: 'auto', padding: '10px 8px 0' }}>
        <div style={{ fontSize: 10.5, fontWeight: 700, color: 'var(--color-text-tertiary)', letterSpacing: '0.08em', textTransform: 'uppercase', padding: '4px 8px 8px' }}>
          {search ? '搜索结果' : '最近对话'}
        </div>

        {filtered.length === 0 && (
          <div style={{ padding: '20px 8px', textAlign: 'center', fontSize: 12, color: 'var(--color-text-tertiary)' }}>
            {search ? '没有匹配的对话' : '暂无对话记录'}
          </div>
        )}

        {filtered.map((c) => {
          const isActive = c.id === activeId
          return (
            <div
              key={c.id}
              onClick={() => setActiveId(c.id)}
              style={{
                display: 'flex', alignItems: 'center', gap: 6,
                padding: '8px 8px', borderRadius: 8,
                cursor: 'pointer', marginBottom: 1,
                background: isActive ? 'var(--color-surface-raised)' : 'transparent',
                border: isActive ? '1px solid var(--color-border)' : '1px solid transparent',
                transition: 'all 130ms',
              }}
              onMouseEnter={e => { if (!isActive) e.currentTarget.style.background = 'var(--color-surface-raised)' }}
              onMouseLeave={e => { if (!isActive) e.currentTarget.style.background = 'transparent' }}
            >
              {/* Icon */}
              <div style={{ flexShrink: 0, color: isActive ? 'var(--color-accent)' : 'var(--color-text-tertiary)' }}>
                <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
                  <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/>
                </svg>
              </div>

              {editingId === c.id ? (
                <input
                  autoFocus
                  value={editingTitle}
                  onChange={(e) => setEditingTitle(e.target.value)}
                  onBlur={commitRename}
                  onKeyDown={(e) => { if (e.key === 'Enter') commitRename(); if (e.key === 'Escape') setEditingId(null) }}
                  onClick={(e) => e.stopPropagation()}
                  style={{
                    flex: 1, background: 'var(--color-canvas)', border: '1px solid var(--color-accent)',
                    borderRadius: 5, padding: '2px 6px', fontSize: 12.5, color: 'var(--color-text-primary)',
                    outline: 'none', fontFamily: 'var(--font-ui)',
                  }}
                />
              ) : (
                <>
                  <span style={{
                    flex: 1, fontSize: 12.5, color: isActive ? 'var(--color-text-primary)' : 'var(--color-text-secondary)',
                    overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
                    letterSpacing: '-0.05px',
                  }}>
                    {c.title}
                  </span>
                  <span style={{ fontSize: 10, color: 'var(--color-text-tertiary)', flexShrink: 0 }}>
                    {timeAgo(c.updatedAt)}
                  </span>
                  <button
                    onClick={(e) => startRename(c, e)}
                    title="重命名"
                    style={{ padding: 3, borderRadius: 4, color: 'var(--color-text-tertiary)', opacity: 0, transition: 'opacity 130ms' }}
                    className="conv-action"
                  >
                    <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                      <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/>
                      <path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/>
                    </svg>
                  </button>
                  <button
                    onClick={(e) => handleDelete(c.id, e)}
                    title="删除"
                    style={{ padding: 3, borderRadius: 4, color: 'var(--color-text-tertiary)', opacity: 0, transition: 'opacity 130ms' }}
                    className="conv-action"
                  >
                    <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                      <polyline points="3 6 5 6 21 6"/>
                      <path d="M19 6l-1 14H6L5 6"/>
                    </svg>
                  </button>
                </>
              )}
            </div>
          )
        })}
      </div>

      {/* Footer */}
      <div style={{ padding: '8px 8px 14px', borderTop: '1px solid var(--color-border-subtle)' }}>
        {/* Pet */}
        <div style={{ display: 'flex', justifyContent: 'center', padding: '4px 0 8px' }}>
          <Pet />
        </div>

        <button
          onClick={() => useStore.getState().setSettingsOpen(true)}
          style={{
            width: '100%', display: 'flex', alignItems: 'center', gap: 7,
            padding: '8px 8px', borderRadius: 8,
            color: 'var(--color-text-secondary)', fontSize: 12.5,
            transition: 'all 130ms',
          }}
          onMouseEnter={e => { e.currentTarget.style.background = 'var(--color-surface-raised)'; e.currentTarget.style.color = 'var(--color-text-primary)' }}
          onMouseLeave={e => { e.currentTarget.style.background = 'transparent'; e.currentTarget.style.color = 'var(--color-text-secondary)' }}
        >
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
            <circle cx="12" cy="12" r="3"/>
            <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83-2.83l.06-.06A1.65 1.65 0 0 0 4.68 15a1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 2.83-2.83l.06.06A1.65 1.65 0 0 0 9 4.68a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 2.83l-.06.06A1.65 1.65 0 0 0 19.4 9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/>
          </svg>
          设置
        </button>

        <button
          onClick={toggleLogPanel}
          style={{
            width: '100%', display: 'flex', alignItems: 'center', gap: 7,
            padding: '8px 8px', borderRadius: 8,
            color: logPanelOpen ? 'var(--color-accent)' : 'var(--color-text-secondary)',
            fontSize: 12.5, transition: 'all 130ms',
          }}
          onMouseEnter={e => { e.currentTarget.style.background = 'var(--color-surface-raised)'; e.currentTarget.style.color = logPanelOpen ? 'var(--color-accent)' : 'var(--color-text-primary)' }}
          onMouseLeave={e => { e.currentTarget.style.background = 'transparent'; e.currentTarget.style.color = logPanelOpen ? 'var(--color-accent)' : 'var(--color-text-secondary)' }}
        >
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
            <polyline points="4 17 10 11 4 5"/><line x1="12" y1="19" x2="20" y2="19"/>
          </svg>
          日志面板
          {logPanelOpen && <span style={{ marginLeft: 'auto', fontSize: 9, color: 'var(--color-accent)', fontWeight: 700 }}>●</span>}
        </button>
      </div>

      <style>{`
        .conv-action { opacity: 0 !important; }
        div:hover > .conv-action { opacity: 1 !important; }
        div:hover > .conv-action:hover { color: var(--color-text-primary) !important; }
      `}</style>
    </aside>
  )
}
