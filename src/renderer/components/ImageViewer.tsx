/**
 * Maoqiu Claude — Image Viewer
 *
 * Full-featured image viewer component supporting:
 * - Standard images: PNG, JPG, WEBP, GIF, BMP
 * - RAW formats: CR2, CR3, NEF, ARF, RAF, RW2, ORF, DNG (via dcraw / libraw CLI)
 * - Pan, zoom with mouse wheel, fit-to-screen / actual-size toggle
 * - Zoom in/out buttons + keyboard shortcuts
 * - Fullscreen mode (Escape to exit)
 * - Basic EXIF metadata display (from img tag attributes)
 * - Dark overlay background
 *
 * Usage:
 * ```tsx
 * <ImageViewer
 *   src="data:image/png;base64,..."   // dataURL or blob URL or file:// URL
 *   filename="IMG_1234.CR2"
 *   onClose={() => setViewerOpen(false)}
 * />
 * ```
 */

import { useState, useEffect, useRef, useCallback } from 'react'

// Supported RAW extensions (case-insensitive)
export const RAW_EXTENSIONS = new Set([
  'cr2', 'cr3', 'nef', 'arf', 'raf', 'rw2', 'orf', 'dng', 'raw', 'pef', 'srw', 'x3f',
])

export function isRawFile(filename: string): boolean {
  const ext = filename.split('.').pop()?.toLowerCase() ?? ''
  return RAW_EXTENSIONS.has(ext)
}

// EXIF-friendly metadata keys (camera, lens, ISO, etc.)
const EXIF_TAGS: Record<string, string> = {
  Make: '相机',
  Model: '型号',
  DateTimeOriginal: '拍摄时间',
  ExposureTime: '快门速度',
  FNumber: '光圈',
  ISO: 'ISO',
  FocalLength: '焦距',
  LensModel: '镜头',
  GPSLatitude: '纬度',
  GPSLongitude: '经度',
  ImageWidth: '宽度',
  ImageHeight: '高度',
  Orientation: '方向',
  WhiteBalance: '白平衡',
  Flash: '闪光灯',
  ExposureBiasValue: '曝光补偿',
  MeteringMode: '测光模式',
  ExposureProgram: '曝光程序',
}

function formatExposure(v?: string): string {
  if (!v) return ''
  const num = parseFloat(v)
  if (isNaN(num) || num <= 0) return v
  if (num < 1) return `1/${Math.round(1 / num)}s`
  return `${num}s`
}

function formatFNumber(v?: string): string {
  if (!v) return ''
  const num = parseFloat(v)
  if (isNaN(num)) return v
  return `f/${num.toFixed(1)}`
}

interface ExifEntry {
  label: string
  value: string
}

interface ImageViewerProps {
  /** Data URL (data:image/...;base64,...) or blob:// URL or file:// URL */
  src: string
  /** Display filename */
  filename?: string
  /** File size in bytes */
  fileSize?: number
  /** EXIF metadata extracted server-side */
  exif?: Record<string, string>
  /** Called when user closes the viewer */
  onClose: () => void
}

export default function ImageViewer({ src, filename, fileSize, exif = {}, onClose }: ImageViewerProps) {
  const [zoom, setZoom] = useState(1)            // 1 = fit to screen
  const [pan, setPan] = useState({ x: 0, y: 0 })
  const [isDragging, setIsDragging] = useState(false)
  const [dragStart, setDragStart] = useState({ x: 0, y: 0 })
  const [showExif, setShowExif] = useState(false)
  const [isFullscreen, setIsFullscreen] = useState(false)
  // Guard against double-firing: fullscreenchange and keyboard Escape can both trigger
  const closeGuardRef = useRef(false)
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const handleClose = useCallback(() => {
    if (closeGuardRef.current) return
    closeGuardRef.current = true
    onClose()
  }, [onClose])

  // Exit fullscreen handler
  useEffect(() => {
    const onFsChange = () => {
      if (!document.fullscreenElement) {
        setIsFullscreen(false)
        handleClose()
      }
    }
    document.addEventListener('fullscreenchange', onFsChange)
    return () => document.removeEventListener('fullscreenchange', onFsChange)
  }, [handleClose])
  const [loaded, setLoaded] = useState(false)
  const [imageError, setImageError] = useState(false)
  const [imgNaturalSize, setImgNaturalSize] = useState<{ w: number; h: number } | null>(null)
  // eslint-disable-next-line react-hooks/no-unused-vars
  const containerRef = useRef<HTMLDivElement>(null)
  // eslint-disable-next-line react-hooks/no-unused-vars
  const imgRef = useRef<HTMLImageElement>(null)

  // Expose fullscreen API
  useEffect(() => {
    const el = document.documentElement
    if (el.requestFullscreen) {
      el.requestFullscreen().then(() => setIsFullscreen(true)).catch(() => {})
    }
  }, [])

  // Exit fullscreen handler
  useEffect(() => {
    const onFsChange = () => {
      if (!document.fullscreenElement) {
        setIsFullscreen(false)
        onClose()
      }
    }
    document.addEventListener('fullscreenchange', onFsChange)
    return () => document.removeEventListener('fullscreenchange', onFsChange)
  }, [onClose])

  // Keyboard shortcuts
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      switch (e.key) {
        case 'Escape':
          if (isFullscreen) {
            document.exitFullscreen?.()
          } else {
            handleClose()
          }
          break
        case '+':
        case '=':
          setZoom(z => Math.min(z * 1.25, 10))
          break
        case '-':
          setZoom(z => Math.max(z / 1.25, 0.1))
          break
        case '0':
          setZoom(1)
          setPan({ x: 0, y: 0 })
          break
        case 'i':
        case 'I':
          setShowExif(s => !s)
          break
        case 'f':
        case 'F':
          if (!document.fullscreenElement) {
            document.documentElement.requestFullscreen?.()
          }
          break
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [isFullscreen, handleClose])

  // Wheel zoom
  const onWheel = useCallback((e: React.WheelEvent) => {
    e.preventDefault()
    const factor = e.deltaY < 0 ? 1.1 : 0.9
    setZoom(z => Math.max(0.1, Math.min(10, z * factor)))
  }, [])

  // Pan drag
  const onMouseDown = useCallback((e: React.MouseEvent) => {
    if (e.button !== 0) return
    setIsDragging(true)
    setDragStart({ x: e.clientX - pan.x, y: e.clientY - pan.y })
  }, [pan])

  const onMouseMove = useCallback((e: React.MouseEvent) => {
    if (!isDragging) return
    setPan({ x: e.clientX - dragStart.x, y: e.clientY - dragStart.y })
  }, [isDragging, dragStart])

  const onMouseUp = useCallback(() => {
    setIsDragging(false)
  }, [])

  const fitToScreen = useCallback(() => {
    setZoom(1)
    setPan({ x: 0, y: 0 })
  }, [])

  const actualSize = useCallback(() => {
    setZoom(1)
    setPan({ x: 0, y: 0 })
  }, [])

  const zoomIn = () => setZoom(z => Math.min(z * 1.4, 10))
  const zoomOut = () => setZoom(z => Math.max(z / 1.4, 0.1))

  // Build EXIF table
  const exifEntries: ExifEntry[] = Object.entries(exif)
    .filter(([, v]) => v != null && v !== '')
    .map(([k, v]) => ({
      label: EXIF_TAGS[k] ?? k,
      value: k === 'ExposureTime' ? formatExposure(v)
        : k === 'FNumber' ? formatFNumber(v)
        : String(v),
    }))

  // File type badge
  const isRaw = filename ? isRawFile(filename) : false
  const ext = filename?.split('.').pop()?.toUpperCase() ?? ''

  const formatSize = (bytes?: number): string => {
    if (bytes == null || bytes <= 0) return ''
    if (bytes < 1024) return `${bytes} B`
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
    return `${(bytes / 1024 / 1024).toFixed(1)} MB`
  }

  return (
    <div
      style={{
        position: 'fixed', inset: 0, zIndex: 200,
        background: 'rgba(0,0,0,0.92)',
        display: 'flex', flexDirection: 'column',
        userSelect: 'none',
      }}
      onClick={(e) => { if (e.target === e.currentTarget) onClose() }}
    >
      {/* ── Toolbar ─────────────────────────────────────────────────────── */}
      <div style={{
        display: 'flex', alignItems: 'center', justifyContent: 'space-between',
        padding: '0 16px',
        height: 46,
        background: 'rgba(20,20,24,0.95)',
        borderBottom: '1px solid rgba(255,255,255,0.08)',
        flexShrink: 0,
        gap: 12,
      }}>
        {/* Left: filename + type badge */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0, flex: 1 }}>
          {filename && (
            <>
              <span style={{ fontSize: 13, color: 'rgba(255,255,255,0.85)', fontFamily: 'var(--font-mono)', letterSpacing: '-0.2px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                {filename}
              </span>
              {isRaw && (
                <span style={{
                  fontSize: 9.5, fontWeight: 700, letterSpacing: '0.06em',
                  padding: '2px 6px', borderRadius: 4,
                  background: 'rgba(255,180,50,0.15)',
                  border: '1px solid rgba(255,180,50,0.3)',
                  color: 'rgba(255,180,50,0.9)',
                  flexShrink: 0,
                }}>
                  RAW · {ext}
                </span>
              )}
              {!isRaw && ext && (
                <span style={{
                  fontSize: 9.5, fontWeight: 700, letterSpacing: '0.06em',
                  padding: '2px 6px', borderRadius: 4,
                  background: 'rgba(59,130,246,0.12)',
                  border: '1px solid rgba(59,130,246,0.25)',
                  color: 'rgba(100,160,255,0.9)',
                  flexShrink: 0,
                }}>
                  {ext}
                </span>
              )}
              {fileSize && (
                <span style={{ fontSize: 11, color: 'rgba(255,255,255,0.3)', flexShrink: 0 }}>
                  {formatSize(fileSize)}
                </span>
              )}
            </>
          )}
        </div>

        {/* Center: zoom controls */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
          <ToolbarBtn onClick={zoomOut} title="缩小 ( - )">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/>
              <line x1="8" y1="11" x2="14" y2="11"/>
            </svg>
          </ToolbarBtn>

          <button
            onClick={() => setZoom(1)}
            title="适合屏幕 / 实际大小"
            style={{
              minWidth: 52, height: 28, borderRadius: 6,
              background: 'rgba(255,255,255,0.06)',
              border: '1px solid rgba(255,255,255,0.1)',
              color: 'rgba(255,255,255,0.75)',
              fontSize: 11.5, fontFamily: 'var(--font-mono)',
              cursor: 'pointer', letterSpacing: '-0.2px',
              transition: 'background 120ms',
              padding: '0 6px',
            }}
            onMouseEnter={e => (e.currentTarget.style.background = 'rgba(255,255,255,0.1)')}
            onMouseLeave={e => (e.currentTarget.style.background = 'rgba(255,255,255,0.06)')}
          >
            {zoom === 1 ? '适应' : `${Math.round(zoom * 100)}%`}
          </button>

          <ToolbarBtn onClick={zoomIn} title="放大 ( + )">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/>
              <line x1="11" y1="8" x2="11" y2="14"/><line x1="8" y1="11" x2="14" y2="11"/>
            </svg>
          </ToolbarBtn>

          <div style={{ width: 1, height: 18, background: 'rgba(255,255,255,0.1)', margin: '0 4px' }} />

          {/* Fit */}
          <ToolbarBtn onClick={fitToScreen} title="适合屏幕 (0)">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
              <path d="M8 3H5a2 2 0 0 0-2 2v3m18 0V5a2 2 0 0 0-2-2h-3m0 18h3a2 2 0 0 0 2-2v-3M3 16v3a2 2 0 0 0 2 2h3"/>
            </svg>
          </ToolbarBtn>

          {/* Actual size */}
          <ToolbarBtn onClick={actualSize} title="实际大小">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
              <rect x="3" y="3" width="18" height="18" rx="2"/><path d="M9 3v18M3 9h6M3 15h6M15 3v18M21 9h-6M21 15h-6"/>
            </svg>
          </ToolbarBtn>
        </div>

        {/* Right: info + fullscreen + close */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 6, flex: 1, justifyContent: 'flex-end' }}>
          {/* EXIF toggle */}
          {(exifEntries.length > 0 || imgNaturalSize) && (
            <button
              onClick={() => setShowExif(s => !s)}
              title="图片信息 ( i )"
              style={{
                height: 28, padding: '0 10px', borderRadius: 6,
                background: showExif ? 'rgba(59,130,246,0.2)' : 'rgba(255,255,255,0.06)',
                border: `1px solid ${showExif ? 'rgba(59,130,246,0.4)' : 'rgba(255,255,255,0.1)'}`,
                color: showExif ? 'rgba(100,160,255,0.95)' : 'rgba(255,255,255,0.6)',
                fontSize: 11.5, cursor: 'pointer', transition: 'all 120ms',
                display: 'flex', alignItems: 'center', gap: 5,
              }}
            >
              <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <circle cx="12" cy="12" r="10"/><line x1="12" y1="16" x2="12" y2="12"/><line x1="12" y1="8" x2="12.01" y2="8"/>
              </svg>
              信息
            </button>
          )}

          {/* Fullscreen */}
          {!isFullscreen && (
            <ToolbarBtn onClick={() => document.documentElement.requestFullscreen?.()} title="全屏 ( f )">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M8 3H5a2 2 0 0 0-2 2v3m18 0V5a2 2 0 0 0-2-2h-3m0 18h3a2 2 0 0 0 2-2v-3M3 16v3a2 2 0 0 0 2 2h3"/>
              </svg>
            </ToolbarBtn>
          )}

          {/* Close */}
          <ToolbarBtn onClick={handleClose} title="关闭 ( Esc )" isClose>
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2">
              <line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/>
            </svg>
          </ToolbarBtn>
        </div>
      </div>

      {/* ── Image canvas ────────────────────────────────────────────────── */}
      <div
        ref={containerRef}
        style={{
          flex: 1, position: 'relative', overflow: 'hidden',
          cursor: isDragging ? 'grabbing' : (zoom !== 1 ? 'grab' : 'default'),
          background: 'transparent',
        }}
        onWheel={onWheel}
        onMouseDown={onMouseDown}
        onMouseMove={onMouseMove}
        onMouseUp={onMouseUp}
        onMouseLeave={onMouseUp}
      >
        {/* Loading spinner */}
        {!loaded && !imageError && (
          <div style={{
            position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center',
          }}>
            <div style={{
              width: 32, height: 32, borderRadius: '50%',
              border: '2.5px solid rgba(255,255,255,0.1)',
              borderTopColor: 'rgba(59,130,246,0.8)',
              animation: 'spin 0.8s linear infinite',
            }} />
          </div>
        )}

        {/* Error state */}
        {imageError && (
          <div style={{
            position: 'absolute', inset: 0, display: 'flex', flexDirection: 'column',
            alignItems: 'center', justifyContent: 'center', gap: 12,
          }}>
            <svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="rgba(255,100,100,0.5)" strokeWidth="1.5">
              <rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="8.5" cy="8.5" r="1.5"/>
              <polyline points="21 15 16 10 5 21"/>
              <line x1="2" y1="2" x2="22" y2="22"/>
            </svg>
            <span style={{ fontSize: 13, color: 'rgba(255,100,100,0.8)' }}>无法加载图片</span>
          </div>
        )}

        {/* RAW placeholder */}
        {isRaw && !imageError && !loaded && (
          <div style={{
            position: 'absolute', inset: 0, display: 'flex', flexDirection: 'column',
            alignItems: 'center', justifyContent: 'center', gap: 12,
          }}>
            <svg width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="rgba(255,180,50,0.4)" strokeWidth="1.2">
              <rect x="3" y="3" width="18" height="18" rx="2"/>
              <circle cx="8.5" cy="8.5" r="1.5"/>
              <polyline points="21 15 16 10 5 21"/>
            </svg>
            <span style={{ fontSize: 13, color: 'rgba(255,180,50,0.7)' }}>
              RAW 格式 · {ext}
            </span>
            <span style={{ fontSize: 11.5, color: 'rgba(255,255,255,0.25)' }}>
              通过 dcraw / libraw 转换后显示
            </span>
          </div>
        )}

        {/* The image */}
        <img
          ref={imgRef}
          src={src}
          alt={filename ?? '图片'}
          onLoad={(e) => {
            setLoaded(true)
            const img = e.currentTarget
            if (img.naturalWidth && img.naturalHeight) {
              setImgNaturalSize({ w: img.naturalWidth, h: img.naturalHeight })
            }
          }}
          onError={() => setImageError(true)}
          draggable={false}
          style={{
            position: 'absolute',
            left: '50%', top: '50%',
            transform: `translate(-50%,-50%) translate(${pan.x}px, ${pan.y}px) scale(${zoom})`,
            transformOrigin: 'center center',
            maxWidth: zoom === 1 ? '95%' : 'none',
            maxHeight: zoom === 1 ? '95%' : 'none',
            objectFit: 'contain',
            display: 'block',
            pointerEvents: 'none',
            opacity: loaded ? 1 : 0,
            transition: loaded ? 'none' : 'opacity 200ms',
          }}
        />

        {/* Zoom hint when zoomed */}
        {zoom !== 1 && (
          <div style={{
            position: 'absolute', bottom: 16, left: '50%', transform: 'translateX(-50%)',
            background: 'rgba(0,0,0,0.6)', borderRadius: 20,
            padding: '4px 12px', fontSize: 11, color: 'rgba(255,255,255,0.4)',
            pointerEvents: 'none',
          }}>
            滚轮缩放 · 拖动平移 · Esc 退出
          </div>
        )}
      </div>

      {/* ── EXIF sidebar ────────────────────────────────────────────────── */}
      {showExif && (
        <div style={{
          position: 'absolute', right: 0, top: 46, bottom: 0, width: 280,
          background: 'rgba(16,16,20,0.97)',
          borderLeft: '1px solid rgba(255,255,255,0.08)',
          overflowY: 'auto',
          padding: '16px 0',
          animation: 'slideInRight 150ms ease-out',
        }}>
          <div style={{ padding: '0 16px 12px', borderBottom: '1px solid rgba(255,255,255,0.06)', marginBottom: 12 }}>
            <div style={{ fontSize: 12, fontWeight: 600, color: 'rgba(255,255,255,0.7)', marginBottom: 6 }}>图片信息</div>
            {imgNaturalSize && (
              <div style={{ fontSize: 11, color: 'rgba(255,255,255,0.35)', fontFamily: 'var(--font-mono)' }}>
                {imgNaturalSize.w} × {imgNaturalSize.h} px
              </div>
            )}
          </div>

          {exifEntries.length === 0 && !imgNaturalSize && (
            <div style={{ padding: '0 16px', fontSize: 12, color: 'rgba(255,255,255,0.3)', fontStyle: 'italic' }}>
              无 EXIF 数据
            </div>
          )}

          {exifEntries.map(({ label, value }) => (
            <div key={label} style={{
              display: 'flex', justifyContent: 'space-between', alignItems: 'center',
              padding: '5px 16px', gap: 12,
            }}>
              <span style={{ fontSize: 11.5, color: 'rgba(255,255,255,0.4)', flexShrink: 0 }}>{label}</span>
              <span style={{ fontSize: 11.5, color: 'rgba(255,255,255,0.8)', textAlign: 'right', fontFamily: 'var(--font-mono)' }}>{value}</span>
            </div>
          ))}
        </div>
      )}

      <style>{`
        @keyframes spin { to { transform: rotate(360deg); } }
        @keyframes slideInRight { from { transform: translateX(20px); opacity: 0; } to { transform: none; opacity: 1; } }
      `}</style>
    </div>
  )
}

// ─── Small toolbar button helper ─────────────────────────────────────────────

function ToolbarBtn({
  children, onClick, title, isClose = false,
}: {
  children: React.ReactNode
  onClick: () => void
  title?: string
  isClose?: boolean
}) {
  return (
    <button
      onClick={onClick}
      title={title}
      style={{
        width: 28, height: 28, borderRadius: 6,
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        color: isClose ? 'rgba(255,100,100,0.7)' : 'rgba(255,255,255,0.55)',
        background: isClose ? 'rgba(255,100,100,0.08)' : 'rgba(255,255,255,0.05)',
        border: `1px solid ${isClose ? 'rgba(255,100,100,0.2)' : 'rgba(255,255,255,0.08)'}`,
        cursor: 'pointer', transition: 'all 120ms',
      }}
      onMouseEnter={e => {
        e.currentTarget.style.background = isClose ? 'rgba(255,100,100,0.15)' : 'rgba(255,255,255,0.1)'
        e.currentTarget.style.color = isClose ? 'rgba(255,100,100,0.95)' : 'rgba(255,255,255,0.9)'
      }}
      onMouseLeave={e => {
        e.currentTarget.style.background = isClose ? 'rgba(255,100,100,0.08)' : 'rgba(255,255,255,0.05)'
        e.currentTarget.style.color = isClose ? 'rgba(255,100,100,0.7)' : 'rgba(255,255,255,0.55)'
      }}
    >
      {children}
    </button>
  )
}
