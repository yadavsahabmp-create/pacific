import React, { useRef, useState } from 'react'
import { ZoomIn, Check, X } from 'lucide-react'

const CROP_SIZE = 240 // Preview circle diameter in px
const OUT_SIZE = 160  // Saved avatar size in px (~10 KB JPEG)

export default function AvatarCropModal({ imageSrc, onCancel, onSave }) {
  const [zoom, setZoom] = useState(1)
  const [offset, setOffset] = useState({ x: 0, y: 0 })
  const [nat, setNat] = useState({ w: 1, h: 1 })
  const dragging = useRef(false)
  const lastPos = useRef({ x: 0, y: 0 })
  const imgRef = useRef(null)

  const baseScale = Math.max(CROP_SIZE / nat.w, CROP_SIZE / nat.h)
  const scale = baseScale * zoom

  function clampOffset(nx, ny, nextScale = scale) {
    const halfW = Math.max(0, (nat.w * nextScale - CROP_SIZE) / 2)
    const halfH = Math.max(0, (nat.h * nextScale - CROP_SIZE) / 2)
    return {
      x: Math.max(-halfW, Math.min(halfW, nx)),
      y: Math.max(-halfH, Math.min(halfH, ny)),
    }
  }

  function startDrag(clientX, clientY) {
    dragging.current = true
    lastPos.current = { x: clientX, y: clientY }
  }

  function moveDrag(clientX, clientY) {
    if (!dragging.current) return
    const dx = clientX - lastPos.current.x
    const dy = clientY - lastPos.current.y
    lastPos.current = { x: clientX, y: clientY }
    setOffset((o) => clampOffset(o.x + dx, o.y + dy))
  }

  function endDrag() {
    dragging.current = false
  }

  function handleZoom(nextZoom) {
    const z = Number(nextZoom)
    setZoom(z)
    setOffset((o) => clampOffset(o.x, o.y, baseScale * z))
  }

  function handleConfirm() {
    const img = imgRef.current
    if (!img) return
    const canvas = document.createElement('canvas')
    canvas.width = OUT_SIZE
    canvas.height = OUT_SIZE
    const ctx = canvas.getContext('2d')
    ctx.fillStyle = '#ffffff'
    ctx.fillRect(0, 0, OUT_SIZE, OUT_SIZE)

    const ratio = OUT_SIZE / CROP_SIZE
    const drawW = nat.w * scale * ratio
    const drawH = nat.h * scale * ratio
    const dx = (OUT_SIZE - drawW) / 2 + offset.x * ratio
    const dy = (OUT_SIZE - drawH) / 2 + offset.y * ratio

    ctx.drawImage(img, dx, dy, drawW, drawH)
    onSave(canvas.toDataURL('image/jpeg', 0.82))
  }

  return (
    <div
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
      onMouseMove={(e) => moveDrag(e.clientX, e.clientY)}
      onMouseUp={endDrag}
      onMouseLeave={endDrag}
      onTouchMove={(e) => {
        if (e.touches[0]) moveDrag(e.touches[0].clientX, e.touches[0].clientY)
      }}
      onTouchEnd={endDrag}
    >
      <div className="bg-white rounded-3xl shadow-2xl max-w-xs w-full p-5 space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-bold text-slate-900">Adjust Profile Photo</h3>
          <button type="button" onClick={onCancel} className="text-slate-400 hover:text-slate-700">
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Circular WhatsApp-style Crop Window */}
        <div
          className="relative mx-auto rounded-full overflow-hidden bg-slate-900 cursor-grab active:cursor-grabbing select-none touch-none ring-4 ring-slate-200"
          style={{ width: CROP_SIZE, height: CROP_SIZE }}
          onMouseDown={(e) => { e.preventDefault(); startDrag(e.clientX, e.clientY) }}
          onTouchStart={(e) => { if (e.touches[0]) startDrag(e.touches[0].clientX, e.touches[0].clientY) }}
        >
          <img
            ref={imgRef}
            src={imageSrc}
            alt="Crop preview"
            draggable={false}
            onLoad={(e) => setNat({ w: e.currentTarget.naturalWidth, h: e.currentTarget.naturalHeight })}
            className="pointer-events-none max-w-none absolute left-1/2 top-1/2"
            style={{
              width: nat.w * scale,
              height: nat.h * scale,
              transform: `translate(calc(-50% + ${offset.x}px), calc(-50% + ${offset.y}px))`,
            }}
          />
        </div>

        <p className="text-[11px] text-center text-slate-400">Drag to move · slider se zoom karo</p>

        <div className="flex items-center gap-2.5 px-1">
          <ZoomIn className="w-4 h-4 text-slate-500 shrink-0" />
          <input
            type="range"
            min="1"
            max="3"
            step="0.05"
            value={zoom}
            onChange={(e) => handleZoom(e.target.value)}
            className="w-full accent-slate-900"
          />
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onCancel}
            className="flex-1 px-4 py-2 rounded-xl border border-slate-300 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleConfirm}
            className="flex-1 inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold"
          >
            <Check className="w-3.5 h-3.5" /> Apply
          </button>
        </div>
      </div>
    </div>
  )
}
