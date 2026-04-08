import { useState, useEffect, useRef, useCallback } from 'react'
import { useStore } from '../store/appStore'

type PetMood = 'idle' | 'thinking' | 'happy'
type PetAnimation = 'none' | 'wobble' | 'jump' | 'blink' | 'spin'

// ─── Quick menu ───────────────────────────────────────────────────────────────
function QuickMenu({ x, y, onClose }: { x: number; y: number; onClose: () => void }) {
  const { setSettingsOpen, addConversation, setActiveId, conversations, activeId } = useStore()

  const items = [
    {
      label: '新建对话',
      icon: 'M12 5v14M5 12h14',
      action: () => {
        const conv = {
          id: crypto.randomUUID(), title: '新对话',
          messages: [], createdAt: Date.now(), updatedAt: Date.now(),
        }
        addConversation(conv)
        setActiveId(conv.id)
        onClose()
      },
    },
    {
      label: '清空当前对话',
      icon: 'M3 6h18M8 6V4h8v2M19 6l-1 14H6L5 6',
      action: () => {
        if (activeId) {
          const store = useStore.getState()
          store.setConversations(store.conversations.filter(c => c.id !== activeId))
          store.setActiveId(null)
          window.electronAPI.saveConversations(useStore.getState().conversations)
        }
        onClose()
      },
      danger: true,
    },
    {
      label: '打开设置',
      icon: 'M12 3a9 9 0 1 0 9 9M12 3v3m0 12v-3',
      action: () => { setSettingsOpen(true); onClose() },
    },
  ]

  useEffect(() => {
    const handler = () => onClose()
    // defer so own click isn't immediately swallowed
    const id = setTimeout(() => window.addEventListener('click', handler), 0)
    return () => { clearTimeout(id); window.removeEventListener('click', handler) }
  }, [onClose])

  return (
    <div style={{
      position: 'fixed', left: x, top: y,
      background: 'var(--color-surface-raised)',
      border: '1px solid var(--color-border)',
      borderRadius: 10,
      boxShadow: '0 8px 32px rgba(0,0,0,0.55)',
      zIndex: 9999,
      minWidth: 172,
      overflow: 'hidden',
      animation: 'menuPopIn 120ms ease-out',
    }}>
      {items.map((item, i) => (
        <button
          key={i}
          onClick={item.action}
          style={{
            width: '100%', display: 'flex', alignItems: 'center', gap: 9,
            padding: '8px 12px', background: 'transparent',
            color: item.danger ? 'var(--color-error)' : 'var(--color-text-primary)',
            fontSize: 12.5, cursor: 'pointer', border: 'none', textAlign: 'left',
            transition: 'background 100ms',
          }}
          onMouseEnter={e => (e.currentTarget.style.background = 'var(--color-accent-soft)')}
          onMouseLeave={e => (e.currentTarget.style.background = 'transparent')}
        >
          <svg width="13" height="13" viewBox="0 0 24 24" fill="none"
            stroke="currentColor" strokeWidth="2" style={{ flexShrink: 0 }}>
            <path d={item.icon} />
          </svg>
          {item.label}
        </button>
      ))}
      <style>{`@keyframes menuPopIn { from { opacity:0; transform:scale(0.92) translateY(-4px) } to { opacity:1; transform:scale(1) translateY(0) } }`}</style>
    </div>
  )
}

// ─── Pet ─────────────────────────────────────────────────────────────────────
interface Props {
  containerRef?: React.RefObject<HTMLDivElement | null>
}

export default function Pet({ containerRef }: Props) {
  const { isStreaming } = useStore()
  const [mood, setMood] = useState<PetMood>('idle')
  const [anim, setAnim] = useState<PetAnimation>('none')
  const [showTip, setShowTip] = useState(false)
  const [tipText, setTipText] = useState('')
  const [showMenu, setShowMenu] = useState(false)
  const [menuPos, setMenuPos] = useState({ x: 0, y: 0 })
  const [timeStr, setTimeStr] = useState('')

  // Freely-draggable mode
  const [freeMode, setFreeMode] = useState(false)
  const [freePos, setFreePos] = useState({ x: 0, y: 0 })
  const [dragging, setDragging] = useState(false)
  const [dragOff, setDragOff] = useState({ x: 0, y: 0 })
  const [mounted, setMounted] = useState(false)

  const petRef = useRef<HTMLDivElement>(null)
  const tipTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const animTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const idleTimer = useRef<ReturnType<typeof setInterval> | null>(null)

  // ── Mount + localStorage ─────────────────────────────────────────────────
  useEffect(() => {
    try {
      const saved = localStorage.getItem('pet-free-pos')
      if (saved) {
        const p = JSON.parse(saved)
        setFreePos(p)
        setFreeMode(true)
      }
    } catch { /* ignore */ }
    setMounted(true)
  }, [])

  // ── Mood from streaming ───────────────────────────────────────────────────
  useEffect(() => {
    setMood(isStreaming ? 'thinking' : 'idle')
  }, [isStreaming])

  // ── Time string ────────────────────────────────────────────────────────────
  useEffect(() => {
    const fmt = () => setTimeStr(
      new Date().toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' }),
    )
    fmt()
    const id = setInterval(fmt, 30000)
    return () => clearInterval(id)
  }, [])

  // ── Random idle tip ───────────────────────────────────────────────────────
  useEffect(() => {
    const tips = [
      '点击聊天~', '有什么想问的吗？', '我是你的 AI 助手',
      '试试右键菜单哦~', '当前时间',
    ]
    const schedule = () => {
      tipTimer.current = setTimeout(() => {
        const pick = tips[Math.floor(Math.random() * tips.length)]
        setTipText(pick === '当前时间' ? `🕐 ${timeStr}` : pick)
        setShowTip(true)
        tipTimer.current = setTimeout(() => setShowTip(false), 3500)
        schedule()
      }, 7000)
    }
    schedule()
    return () => { if (tipTimer.current) clearTimeout(tipTimer.current) }
  }, [timeStr])

  // ── Random blink ──────────────────────────────────────────────────────────
  useEffect(() => {
    if (mood !== 'idle' || freeMode) return
    idleTimer.current = setInterval(() => {
      if (Math.random() < 0.35) {
        setAnim('blink')
        if (animTimer.current) clearTimeout(animTimer.current)
        animTimer.current = setTimeout(() => setAnim('none'), 320)
      }
    }, 5000)
    return () => { if (idleTimer.current) clearInterval(idleTimer.current) }
  }, [mood, freeMode])

  // ── Click animation cycle ─────────────────────────────────────────────────
  const cycleAnim = useCallback(() => {
    const cycle: PetAnimation[] = ['wobble', 'jump', 'blink', 'spin']
    setAnim(a => {
      const next = cycle[(cycle.indexOf(a) + 1) % cycle.length]
      if (animTimer.current) clearTimeout(animTimer.current)
      animTimer.current = setTimeout(() => setAnim('none'), 800)
      return next
    })
    const clickTips = ['真棒~', '想聊什么？', '👋 你好!', '点我干嘛~', '🫶']
    setTipText(clickTips[Math.floor(Math.random() * clickTips.length)])
    setShowTip(true)
    if (tipTimer.current) clearTimeout(tipTimer.current)
    tipTimer.current = setTimeout(() => setShowTip(false), 2500)
  }, [])

  // ── Right-click menu ──────────────────────────────────────────────────────
  const handleContextMenu = useCallback((e: React.MouseEvent) => {
    e.preventDefault()
    e.stopPropagation()
    const x = Math.min(e.clientX, window.innerWidth - 180)
    const y = Math.min(e.clientY, window.innerHeight - 150)
    setMenuPos({ x, y })
    setShowMenu(true)
  }, [])

  // ── Drag ──────────────────────────────────────────────────────────────────
  const handleMouseDown = useCallback((e: React.MouseEvent) => {
    if (e.button !== 0) return
    e.preventDefault()
    e.stopPropagation()
    setDragging(true)
    setDragOff({ x: e.clientX, y: e.clientY })

    if (!freeMode && petRef.current) {
      // Promote to free mode — compute initial viewport position
      const rect = petRef.current.getBoundingClientRect()
      setFreePos({ x: rect.left, y: rect.top })
      setFreeMode(true)
    }
  }, [freeMode])

  useEffect(() => {
    if (!dragging) return
    const onMove = (ev: MouseEvent) => {
      const x = Math.max(0, Math.min(ev.clientX - dragOff.x, window.innerWidth - 54))
      const y = Math.max(0, Math.min(ev.clientY - dragOff.y, window.innerHeight - 54))
      setFreePos(p => ({ x: p.x + (ev.movementX), y: p.y + (ev.movementY) }))
    }
    const onUp = () => {
      setDragging(false)
      try {
        localStorage.setItem('pet-free-pos', JSON.stringify(freePos))
      } catch { /* ignore */ }
    }
    window.addEventListener('mousemove', onMove)
    window.addEventListener('mouseup', onUp)
    return () => {
      window.removeEventListener('mousemove', onMove)
      window.removeEventListener('mouseup', onUp)
    }
  }, [dragging, dragOff, freePos, freeMode])

  // ── Helpers ───────────────────────────────────────────────────────────────
  const animStyle = (): React.CSSProperties => {
    if (dragging) return { cursor: 'grabbing' }
    switch (anim) {
      case 'wobble': return { animation: 'petWobble 420ms ease-in-out' }
      case 'jump':   return { animation: 'petJump 520ms cubic-bezier(0.22,1,0.36,1)' }
      case 'blink':  return { animation: 'petBlink 320ms ease' }
      case 'spin':   return { animation: 'petSpin 650ms cubic-bezier(0.4,0,0.6,1)' }
      default:       return {}
    }
  }

  const eyeStyle = (): React.CSSProperties => {
    if (anim === 'blink')   return { transform: 'scaleY(0.06)', transformOrigin: 'center' }
    if (mood === 'thinking') return { transform: 'scaleY(0.38)', transformOrigin: 'center' }
    return {}
  }

  const petBody = (
    <div style={{
      width: 46, height: 46, borderRadius: '50%',
      background: 'linear-gradient(145deg, #2d7ff9 0%, #1a4fd4 100%)',
      border: '2px solid rgba(255,255,255,0.13)',
      boxShadow: dragging
        ? '0 10px 30px rgba(45,127,249,0.55), 0 2px 8px rgba(0,0,0,0.3)'
        : freeMode
        ? '0 6px 20px rgba(45,127,249,0.45), 0 1px 4px rgba(0,0,0,0.3)'
        : '0 4px 14px rgba(45,127,249,0.38), 0 1px 3px rgba(0,0,0,0.25)',
      display: 'flex', alignItems: 'center', justifyContent: 'center',
      animation: !dragging && anim === 'none' && !freeMode ? 'petFloat 3s ease-in-out infinite' : undefined,
      transition: 'box-shadow 200ms',
      position: 'relative',
    }}>
      {/* Face */}
      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 5 }}>
        <div style={{ display: 'flex', gap: 8 }}>
          {[0, 1].map(i => (
            <div key={i} style={{
              width: mood === 'thinking' ? 8 : 7,
              height: mood === 'thinking' ? 4 : 7,
              background: '#fff',
              borderRadius: '50%',
              transition: 'all 250ms ease',
              ...eyeStyle(),
              boxShadow: '0 1px 2px rgba(0,0,0,0.18)',
              overflow: 'hidden',
            }}>
              {mood !== 'thinking' && (
                <div style={{
                  width: 3, height: 3,
                  background: '#1a4fd4',
                  borderRadius: '50%',
                  margin: 'auto',
                  marginTop: 1,
                }} />
              )}
            </div>
          ))}
        </div>
        <div style={{
          width: mood === 'happy' ? 11 : mood === 'thinking' ? 5 : 7,
          height: mood === 'happy' ? 5 : mood === 'thinking' ? 2 : 3,
          background: mood === 'thinking' ? 'transparent' : '#fff',
          borderRadius: mood === 'happy' ? '0 0 10px 10px' : '50%',
          transition: 'all 250ms ease',
          borderBottom: mood === 'thinking' ? '2px solid #fff' : 'none',
        }} />
      </div>

      {/* Thinking ring */}
      {mood === 'thinking' && (
        <div style={{
          position: 'absolute', inset: -3,
          borderRadius: '50%',
          border: '2px solid rgba(255,255,255,0.28)',
          animation: 'petRing 1.2s ease-in-out infinite',
        }} />
      )}

      {/* Dragging ring */}
      {dragging && (
        <div style={{
          position: 'absolute', inset: -4,
          borderRadius: '50%',
          border: '2px dashed rgba(255,255,255,0.45)',
          animation: 'petRing 750ms ease-in-out infinite',
        }} />
      )}
    </div>
  )

  return (
    <>
      {showMenu && (
        <QuickMenu x={menuPos.x} y={menuPos.y} onClose={() => setShowMenu(false)} />
      )}

      {/* Pet node */}
      <div
        ref={petRef}
        onMouseDown={handleMouseDown}
        onClick={cycleAnim}
        onContextMenu={handleContextMenu}
        title="Claude 宠物 · 左键点击动画/拖拽 · 右键打开菜单"
        style={{
          position: freeMode ? 'fixed' : 'relative',
          left: freeMode && mounted ? freePos.x : undefined,
          top: freeMode && mounted ? freePos.y : undefined,
          zIndex: freeMode ? 1000 : undefined,
          ...animStyle(),
          cursor: dragging ? 'grabbing' : 'grab',
          userSelect: 'none',
          display: 'inline-flex',
          flexDirection: 'column',
          alignItems: 'center',
        }}
      >
        {/* Speech bubble */}
        <div style={{
          position: 'absolute', bottom: '112%', left: '50%',
          transform: `translateX(-50%) translateY(${showTip ? 0 : 6}px)`,
          background: 'var(--color-surface-raised)',
          border: '1px solid var(--color-border)',
          borderRadius: 10,
          padding: '5px 11px',
          fontSize: 11.5, color: 'var(--color-text-secondary)',
          whiteSpace: 'nowrap',
          boxShadow: '0 4px 16px rgba(0,0,0,0.4)',
          opacity: showTip ? 1 : 0,
          transition: 'opacity 200ms, transform 200ms',
          pointerEvents: 'none',
          zIndex: 2,
        }}>
          {tipText}
          <div style={{
            position: 'absolute', top: '100%', left: '50%',
            transform: 'translateX(-50%)',
            borderLeft: '5px solid transparent',
            borderRight: '5px solid transparent',
            borderTop: '5px solid var(--color-border)',
          }} />
        </div>

        {petBody}
      </div>

      <style>{`
        @keyframes petFloat {
          0%, 100% { transform: translateY(0px); }
          50% { transform: translateY(-5px); }
        }
        @keyframes petRing {
          0%, 100% { transform: scale(1); opacity: 0.6; }
          50% { transform: scale(1.22); opacity: 0.15; }
        }
        @keyframes petWobble {
          0%   { transform: rotate(0deg); }
          22%  { transform: rotate(-16deg) scale(1.07); }
          78%  { transform: rotate(16deg) scale(1.07); }
          100% { transform: rotate(0deg); }
        }
        @keyframes petJump {
          0%   { transform: translateY(0) scale(1); }
          28%  { transform: translateY(-20px) scale(1.1); }
          55%  { transform: translateY(-22px) scale(1.13); }
          80%  { transform: translateY(-6px); }
          100% { transform: translateY(0) scale(1); }
        }
        @keyframes petBlink {
          0%, 100% { transform: scaleY(1); }
          45%      { transform: scaleY(0.05); }
        }
        @keyframes petSpin {
          0%   { transform: rotate(0deg) scale(1); }
          50%  { transform: rotate(200deg) scale(0.82); }
          100% { transform: rotate(360deg) scale(1); }
        }
      `}</style>
    </>
  )
}
