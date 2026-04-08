import { useState, useEffect } from 'react'
import { useStore } from '../store/appStore'

interface SkillItem {
  name: string
  description: string
  priority: number
  tags: string[]
  hidden: boolean
  multiEnable: boolean
}

export default function SkillPanel() {
  const { skillPanelOpen, setSkillPanelOpen, availableSkills, setAvailableSkills, skillSettings, setSkillSettings } = useStore()
  const [localSettings, setLocalSettings] = useState<Record<string, boolean>>({})

  // Load skill settings when panel opens
  useEffect(() => {
    if (!skillPanelOpen) return
    const load = async () => {
      try {
        const settings = await window.electronAPI.getSkillSettings()
        setLocalSettings(settings)
        // Initialize any skills not yet in settings (default to enabled)
        const skills = await window.electronAPI.getAllSkills()
        setAvailableSkills(skills)
        const initialized: Record<string, boolean> = { ...settings }
        for (const s of skills) {
          if (!(s.name in initialized)) {
            initialized[s.name] = true
          }
        }
        setLocalSettings(initialized)
      } catch (e) {
        console.error('Failed to load skills:', e)
      }
    }
    load()
  }, [skillPanelOpen])

  const toggleSkill = async (name: string) => {
    const updated = { ...localSettings, [name]: !localSettings[name] }
    setLocalSettings(updated)
    try {
      await window.electronAPI.setSkillSettings(updated)
      setSkillSettings(updated)
    } catch (e) {
      console.error('Failed to save skill settings:', e)
    }
  }

  const visibleSkills = availableSkills.filter(s => !s.hidden)

  if (!skillPanelOpen) return null

  return (
    <div
      style={{
        position: 'fixed', inset: 0, zIndex: 50,
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        background: 'rgba(0,0,0,0.55)', backdropFilter: 'blur(4px)',
      }}
      onClick={() => setSkillPanelOpen(false)}
    >
      <div
        style={{
          width: '100%', maxWidth: 480,
          background: 'var(--color-surface)',
          border: '1px solid var(--color-border)',
          borderRadius: 'var(--radius-lg)',
          overflow: 'hidden',
          boxShadow: '0 20px 60px rgba(0,0,0,0.5)',
          maxHeight: '80vh', display: 'flex', flexDirection: 'column',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div style={{
          display: 'flex', alignItems: 'center', justifyContent: 'space-between',
          padding: '16px 20px',
          borderBottom: '1px solid var(--color-border-subtle)',
          flexShrink: 0,
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <div style={{
              width: 26, height: 26, borderRadius: 7,
              background: 'rgba(59,130,246,0.15)',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
            }}>
              <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="var(--color-accent)" strokeWidth="2">
                <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/>
              </svg>
            </div>
            <div>
              <div style={{ fontSize: 14, fontWeight: 600, color: 'var(--color-text-primary)' }}>技能管理</div>
              <div style={{ fontSize: 11, color: 'var(--color-text-tertiary)' }}>开启/关闭自动触发的技能</div>
            </div>
          </div>
          <button
            onClick={() => setSkillPanelOpen(false)}
            style={{
              width: 28, height: 28, borderRadius: 'var(--radius-sm)',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              color: 'var(--color-text-tertiary)', transition: 'all 150ms',
            }}
            onMouseEnter={e => { e.currentTarget.style.background = 'var(--color-surface-raised)'; e.currentTarget.style.color = 'var(--color-text-primary)' }}
            onMouseLeave={e => { e.currentTarget.style.background = 'transparent'; e.currentTarget.style.color = 'var(--color-text-tertiary)' }}
          >
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2">
              <line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/>
            </svg>
          </button>
        </div>

        {/* Skill list */}
        <div style={{ flex: 1, overflowY: 'auto', padding: '12px 12px' }}>
          {visibleSkills.length === 0 && (
            <div style={{ padding: '32px 8px', textAlign: 'center', color: 'var(--color-text-tertiary)', fontSize: 13 }}>
              暂无可用技能
            </div>
          )}

          {visibleSkills.map((skill) => {
            const enabled = localSettings[skill.name] !== false
            return (
              <div
                key={skill.name}
                style={{
                  display: 'flex', alignItems: 'flex-start', gap: 12,
                  padding: '12px 12px',
                  borderRadius: 10,
                  marginBottom: 4,
                  background: 'var(--color-surface-raised)',
                  border: `1px solid ${enabled ? 'rgba(59,130,246,0.15)' : 'var(--color-border-subtle)'}`,
                  transition: 'border-color 150ms',
                }}
              >
                {/* Toggle */}
                <button
                  onClick={() => toggleSkill(skill.name)}
                  style={{
                    width: 38, height: 22, borderRadius: 11,
                    background: enabled ? 'var(--color-accent)' : 'var(--color-border)',
                    border: 'none', cursor: 'pointer', flexShrink: 0,
                    position: 'relative', transition: 'background 200ms',
                    marginTop: 2,
                  }}
                  title={enabled ? '点击关闭' : '点击开启'}
                >
                  <div style={{
                    width: 16, height: 16, borderRadius: '50%',
                    background: '#fff',
                    position: 'absolute', top: 3,
                    left: enabled ? 19 : 3,
                    transition: 'left 200ms',
                    boxShadow: '0 1px 3px rgba(0,0,0,0.3)',
                  }} />
                </button>

                {/* Info */}
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 3 }}>
                    <span style={{ fontSize: 13, fontWeight: 600, color: 'var(--color-text-primary)' }}>
                      {skill.name}
                    </span>
                    <span style={{
                      fontSize: 9.5, padding: '1px 6px', borderRadius: 20,
                      background: enabled ? 'rgba(59,130,246,0.12)' : 'var(--color-border-subtle)',
                      color: enabled ? 'var(--color-accent)' : 'var(--color-text-tertiary)',
                      fontWeight: 600, letterSpacing: '0.03em',
                    }}>
                      {enabled ? '已启用' : '已禁用'}
                    </span>
                  </div>
                  <div style={{ fontSize: 12, color: 'var(--color-text-secondary)', lineHeight: 1.5 }}>
                    {skill.description || '无描述'}
                  </div>
                  {skill.tags.length > 0 && (
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4, marginTop: 6 }}>
                      {skill.tags.map(tag => (
                        <span key={tag} style={{
                          fontSize: 10, padding: '1px 6px', borderRadius: 4,
                          background: 'var(--color-canvas)',
                          color: 'var(--color-text-tertiary)',
                        }}>{tag}</span>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )
          })}
        </div>

        {/* Footer */}
        <div style={{
          padding: '12px 20px',
          borderTop: '1px solid var(--color-border-subtle)',
          background: 'var(--color-surface-raised)',
          display: 'flex', justifyContent: 'space-between', alignItems: 'center',
          flexShrink: 0,
        }}>
          <span style={{ fontSize: 11, color: 'var(--color-text-tertiary)' }}>
            禁用后该技能不会被自动匹配触发
          </span>
          <span style={{ fontSize: 11, color: 'var(--color-text-tertiary)', fontFamily: 'var(--font-mono)' }}>
            {availableSkills.length} 个技能
          </span>
        </div>
      </div>
    </div>
  )
}
