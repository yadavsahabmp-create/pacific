import React, { useEffect, useRef, useState } from 'react'
import { Flame, Maximize2, Minimize2, Pause, Play, LogOut, RotateCcw, ImagePlus, X, SlidersHorizontal } from 'lucide-react'
import { supabase, getTodayISO } from '../lib/supabase'

const PRESETS = [17, 26, 43, 63, 97, 123]
const DIAL_SWATCHES = [
  { hex: '#1d5a73', label: 'Peacock Blue' },
  { hex: '#c67f28', label: 'Saffron Gold' },
  { hex: '#171717', label: 'Ink Black' },
  { hex: '#1c6b4d', label: 'Deep Emerald' },
  { hex: '#e7c9d8', label: 'Soft Rose' },
  { hex: '#38bdf8', label: 'Pacific Sky' },
]

const LS_DIAL_KEY = 'pacific_focus_dial_color'
const LS_BG_KEY = 'pacific_focus_custom_bg'
const DEFAULT_BG = '/focus-bg.jpg'

const RING_R = 98
const RING_CIRC = 2 * Math.PI * RING_R

function formatTime(totalSeconds) {
  const h = Math.floor(totalSeconds / 3600)
  const m = Math.floor((totalSeconds % 3600) / 60)
  const s = totalSeconds % 60
  if (h > 0) {
    return `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`
  }
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`
}

export default function FocusLockView({ streak, focusSessions, onRefresh }) {
  const [totalSeconds, setTotalSeconds] = useState(26 * 60)
  const [secondsLeft, setSecondsLeft] = useState(26 * 60)
  const [customH, setCustomH] = useState('0')
  const [customM, setCustomM] = useState('26')
  const [customS, setCustomS] = useState('0')
  const [running, setRunning] = useState(false)
  const [isFullscreen, setIsFullscreen] = useState(false)
  const [statusMsg, setStatusMsg] = useState('')
  const [dialMenuOpen, setDialMenuOpen] = useState(false)
  const [dialColor, setDialColor] = useState(() => {
    try {
      return localStorage.getItem(LS_DIAL_KEY) || '#1d5a73'
    } catch {
      return '#1d5a73'
    }
  })
  const [bgUrl, setBgUrl] = useState(() => {
    try {
      return localStorage.getItem(LS_BG_KEY) || DEFAULT_BG
    } catch {
      return DEFAULT_BG
    }
  })

  const containerRef = useRef(null)
  const dialMenuRef = useRef(null)
  const plannedMinutes = totalSeconds / 60

  useEffect(() => {
    if (!running) return
    const timer = setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          clearInterval(timer)
          setRunning(false)
          saveSession(plannedMinutes, plannedMinutes, 'completed')
          return 0
        }
        return prev - 1
      })
    }, 1000)
    return () => clearInterval(timer)
  }, [running, plannedMinutes])

  useEffect(() => {
    function onFsChange() {
      setIsFullscreen(Boolean(document.fullscreenElement))
    }
    document.addEventListener('fullscreenchange', onFsChange)
    return () => document.removeEventListener('fullscreenchange', onFsChange)
  }, [])

  useEffect(() => {
    if (!dialMenuOpen) return
    function onClickOutside(e) {
      if (dialMenuRef.current && !dialMenuRef.current.contains(e.target)) {
        setDialMenuOpen(false)
      }
    }
    document.addEventListener('mousedown', onClickOutside)
    return () => document.removeEventListener('mousedown', onClickOutside)
  }, [dialMenuOpen])

  function updateDialColor(hex) {
    setDialColor(hex)
    try {
      localStorage.setItem(LS_DIAL_KEY, hex)
    } catch {
      // ignore storage quota
    }
  }

  function handleBgUpload(e) {
    const file = e.target.files?.[0]
    if (!file) return
    if (file.size > 2.5 * 1024 * 1024) {
      alert('Please choose an image under 2.5 MB so it loads instantly.')
      return
    }
    const reader = new FileReader()
    reader.onload = () => {
      const dataUrl = String(reader.result || '')
      setBgUrl(dataUrl)
      try {
        localStorage.setItem(LS_BG_KEY, dataUrl)
      } catch {
        // Fallback: keep in memory for current session
      }
    }
    reader.readAsDataURL(file)
  }

  function resetBg() {
    setBgUrl(DEFAULT_BG)
    try {
      localStorage.removeItem(LS_BG_KEY)
    } catch {
      // ignore
    }
  }

  async function saveSession(planned, completed, status) {
    const { error } = await supabase.from('focus_sessions').insert({
      session_date: getTodayISO(),
      planned_minutes: Math.max(1, Math.round(planned)),
      completed_minutes: Number(completed.toFixed(2)),
      status,
    })
    if (!error) {
      setStatusMsg(
        status === 'completed'
          ? `Session completed! ${Math.round(planned)} min logged — daily streak updated.`
          : `Exited early (${completed.toFixed(1)} min logged). Return when ready.`
      )
      await onRefresh()
    }
  }

  function selectPreset(m) {
    if (running) return
    setTotalSeconds(m * 60)
    setSecondsLeft(m * 60)
    setCustomH(String(Math.floor(m / 60)))
    setCustomM(String(m % 60))
    setCustomS('0')
    setStatusMsg('')
  }

  function applyCustom(e) {
    e.preventDefault()
    if (running) return
    const h = Math.max(0, Math.min(12, parseInt(customH, 10) || 0))
    const m = Math.max(0, Math.min(59, parseInt(customM, 10) || 0))
    const s = Math.max(0, Math.min(59, parseInt(customS, 10) || 0))
    const total = h * 3600 + m * 60 + s
    if (total < 10) return
    setTotalSeconds(total)
    setSecondsLeft(total)
    setStatusMsg('')
  }

  async function toggleFullscreen() {
    try {
      if (!document.fullscreenElement && containerRef.current) {
        await containerRef.current.requestFullscreen()
      } else if (document.fullscreenElement) {
        await document.exitFullscreen()
      }
    } catch {
      // ignore if blocked by browser
    }
  }

  async function exitLock() {
    const elapsedMin = Math.max(0, (totalSeconds - secondsLeft) / 60)
    setRunning(false)
    if (document.fullscreenElement) {
      await document.exitFullscreen().catch(() => {})
    }
    if (elapsedMin >= 0.5) {
      await saveSession(plannedMinutes, elapsedMin, 'exited_early')
    }
    setSecondsLeft(totalSeconds)
  }

  const todayMinutes = focusSessions
    .filter((s) => s.session_date === getTodayISO())
    .reduce((acc, s) => acc + Number(s.completed_minutes || 0), 0)

  const pctRemaining = totalSeconds > 0 ? Math.max(0, Math.min(1, secondsLeft / totalSeconds)) : 0
  const dashOffset = RING_CIRC * (1 - pctRemaining)
  const statusLabel = running ? 'LOCKED IN' : secondsLeft === 0 ? 'COMPLETE' : secondsLeft < totalSeconds ? 'PAUSED' : 'READY'

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2">
        <div>
          <h2 className="text-2xl font-bold text-slate-900">Focus Lock</h2>
          <p className="text-sm text-slate-500">
            Synced circular dial with custom background &amp; color. Exit Lock appears in Fullscreen mode.
          </p>
        </div>
        <div className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-orange-50 border border-orange-200 text-orange-700 font-semibold text-sm">
          <Flame className="w-4 h-4" /> Streak: {streak} day{streak === 1 ? '' : 's'}
        </div>
      </div>

      {/* Main Focus Shell (No .card bg-white class so fullscreen renders cleanly!) */}
      <div
        ref={containerRef}
        className={`relative overflow-hidden flex flex-col items-center justify-center px-5 py-10 transition-all ${
          isFullscreen
            ? 'w-screen h-screen min-h-screen rounded-none border-0 bg-[#ece6df]'
            : 'min-h-[560px] rounded-3xl border border-slate-200 shadow-sm bg-[#ece6df]'
        }`}
      >
        {/* Full-bleed background image */}
        {bgUrl && (
          <img
            src={bgUrl}
            alt=""
            onError={(e) => {
              e.currentTarget.style.display = 'none'
            }}
            className="pointer-events-none absolute inset-0 w-full h-full object-cover"
            style={{ objectPosition: 'center 42%' }}
          />
        )}

        {/* Soft luminous scrim so the circular ring & text stay crisp on any image */}
        <div
          className="pointer-events-none absolute inset-0"
          style={{
            background:
              'radial-gradient(circle at center, rgba(255, 252, 248, 0.25) 0%, rgba(243, 240, 234, 0.58) 100%)',
          }}
        />

        {/* Side Floating Dial (BG Upload + Dial Color) */}
        <div
          ref={dialMenuRef}
          className="absolute right-4 bottom-4 sm:right-5 sm:top-1/2 sm:bottom-auto sm:-translate-y-1/2 z-20"
        >
          {dialMenuOpen && (
            <div className="absolute right-0 bottom-14 sm:bottom-auto sm:top-1/2 sm:-translate-y-1/2 sm:right-14 w-56 rounded-2xl border border-slate-900/15 bg-white/95 backdrop-blur-md shadow-xl p-3.5 text-left space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold uppercase tracking-wider text-slate-600">
                  Focus Theme
                </span>
                <button
                  type="button"
                  onClick={() => setDialMenuOpen(false)}
                  className="text-slate-400 hover:text-slate-700"
                  aria-label="Close theme dial"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>

              {/* Dial Color Picker */}
              <div className="space-y-1.5">
                <div className="text-[11px] font-semibold text-slate-600">Dial Color</div>
                <div className="flex items-center gap-1.5 flex-wrap">
                  {DIAL_SWATCHES.map((sw) => (
                    <button
                      key={sw.hex}
                      type="button"
                      title={sw.label}
                      onClick={() => updateDialColor(sw.hex)}
                      className={`w-5 h-5 rounded-full border-2 transition ${
                        dialColor.toLowerCase() === sw.hex.toLowerCase()
                          ? 'border-slate-900 scale-115'
                          : 'border-white shadow-sm hover:scale-110'
                      }`}
                      style={{ backgroundColor: sw.hex }}
                    />
                  ))}
                  <input
                    type="color"
                    value={dialColor}
                    onChange={(e) => updateDialColor(e.target.value)}
                    title="Pick custom dial color"
                    className="w-6 h-6 p-0 border-0 bg-transparent cursor-pointer"
                  />
                </div>
              </div>

              <div className="h-px bg-slate-200/80" />

              {/* Background Upload / Reset */}
              <div className="space-y-2">
                <div className="text-[11px] font-semibold text-slate-600">Background</div>
                <label className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold cursor-pointer transition">
                  <ImagePlus className="w-3.5 h-3.5" /> Upload Image
                  <input type="file" accept="image/*" onChange={handleBgUpload} className="hidden" />
                </label>
                {bgUrl !== DEFAULT_BG && (
                  <button
                    type="button"
                    onClick={resetBg}
                    className="w-full inline-flex items-center justify-center gap-1 px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-rose-50 text-slate-700 hover:text-rose-700 text-xs font-medium transition"
                  >
                    <X className="w-3 h-3" /> Reset Default BG
                  </button>
                )}
              </div>
            </div>
          )}

          <button
            type="button"
            onClick={() => setDialMenuOpen((o) => !o)}
            title="Background & Dial Color"
            aria-label="Open background and dial settings"
            className="w-11 h-11 rounded-full bg-white/88 hover:bg-white border border-slate-900/15 shadow-md backdrop-blur-md grid place-items-center transition hover:scale-105 active:scale-95"
            style={{ color: dialColor }}
          >
            {dialMenuOpen ? <X className="w-4 h-4" /> : <SlidersHorizontal className="w-4 h-4" />}
          </button>
        </div>

        <div className="relative z-10 flex flex-col items-center w-full max-w-xl">
          {/* Circular Synced Progress Ring */}
          <div className={`relative grid place-items-center mb-6 ${isFullscreen ? 'w-72 h-72 sm:w-80 sm:h-80' : 'w-60 h-60 sm:w-64 sm:h-64'}`}>
            <svg viewBox="0 0 220 220" className="absolute inset-0 w-full h-full -rotate-90">
              <circle
                cx="110"
                cy="110"
                r={RING_R}
                fill="rgba(255, 255, 255, 0.34)"
                stroke="rgba(23, 23, 23, 0.16)"
                strokeWidth="8"
              />
              <circle
                cx="110"
                cy="110"
                r={RING_R}
                fill="none"
                stroke={dialColor}
                strokeWidth="8"
                strokeLinecap="round"
                strokeDasharray={RING_CIRC}
                strokeDashoffset={dashOffset}
                style={{ transition: 'stroke-dashoffset 0.8s linear' }}
              />
            </svg>

            <div className="relative z-10 text-center">
              <div
                className={`font-bold tabular-nums leading-none text-slate-900 ${
                  isFullscreen ? 'text-6xl sm:text-7xl' : 'text-5xl sm:text-6xl'
                }`}
                style={{ textShadow: '0 2px 14px rgba(255,255,255,0.9)' }}
              >
                {formatTime(secondsLeft)}
              </div>
              <div
                className="text-[11px] font-bold tracking-[0.22em] text-slate-700 mt-2 uppercase"
                style={{ textShadow: '0 1px 8px rgba(255,255,255,0.9)' }}
              >
                {statusLabel}
              </div>
              <div className="text-[11px] text-slate-600 mt-1 font-medium">
                Today: <b>{todayMinutes.toFixed(0)} min</b>
              </div>
            </div>
          </div>

          {/* Preset Pills */}
          <div className="flex flex-wrap justify-center gap-2 mb-4">
            {PRESETS.map((p) => {
              const active = totalSeconds === p * 60
              return (
                <button
                  key={p}
                  type="button"
                  disabled={running}
                  onClick={() => selectPreset(p)}
                  className="px-3.5 py-1.5 rounded-full text-xs font-bold border backdrop-blur-sm transition disabled:opacity-50"
                  style={
                    active
                      ? { backgroundColor: dialColor, borderColor: dialColor, color: '#ffffff' }
                      : { backgroundColor: 'rgba(255,255,255,0.78)', borderColor: 'rgba(23,23,23,0.22)', color: '#171717' }
                  }
                >
                  {p}m
                </button>
              )
            })}
          </div>

          {/* Custom H / M / S */}
          {!running && (
            <form
              onSubmit={applyCustom}
              className="inline-flex items-end gap-2.5 px-4 py-2.5 rounded-2xl border border-slate-900/15 bg-white/75 backdrop-blur-md mb-5"
            >
              <div className="flex flex-col gap-0.5">
                <label className="text-[10px] font-semibold text-slate-500">HRS</label>
                <input
                  type="number"
                  min="0"
                  max="12"
                  value={customH}
                  onChange={(e) => setCustomH(e.target.value)}
                  className="w-12 text-center rounded-lg border border-slate-300 bg-white px-1 py-1 text-xs font-bold text-slate-900"
                />
              </div>
              <div className="flex flex-col gap-0.5">
                <label className="text-[10px] font-semibold text-slate-500">MIN</label>
                <input
                  type="number"
                  min="0"
                  max="59"
                  value={customM}
                  onChange={(e) => setCustomM(e.target.value)}
                  className="w-12 text-center rounded-lg border border-slate-300 bg-white px-1 py-1 text-xs font-bold text-slate-900"
                />
              </div>
              <div className="flex flex-col gap-0.5">
                <label className="text-[10px] font-semibold text-slate-500">SEC</label>
                <input
                  type="number"
                  min="0"
                  max="59"
                  value={customS}
                  onChange={(e) => setCustomS(e.target.value)}
                  className="w-12 text-center rounded-lg border border-slate-300 bg-white px-1 py-1 text-xs font-bold text-slate-900"
                />
              </div>
              <button
                type="submit"
                className="px-3 py-1.5 rounded-lg bg-slate-900 text-white text-xs font-semibold hover:opacity-90"
              >
                Set
              </button>
            </form>
          )}

          {/* Action Buttons */}
          <div className="flex flex-wrap justify-center gap-2.5">
            <button
              type="button"
              onClick={() => {
                if (secondsLeft === 0) setSecondsLeft(totalSeconds)
                setRunning((r) => !r)
                setStatusMsg('')
              }}
              className="inline-flex items-center gap-2 px-6 py-2.5 rounded-full text-white text-sm font-bold shadow-sm transition hover:opacity-95"
              style={{ backgroundColor: dialColor }}
            >
              {running ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
              {running ? 'Pause' : secondsLeft === 0 ? 'Restart' : secondsLeft < totalSeconds ? 'Resume' : 'Start Focus'}
            </button>

            <button
              type="button"
              onClick={toggleFullscreen}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-full bg-white/85 hover:bg-white text-slate-900 border border-slate-900/20 text-sm font-semibold backdrop-blur-sm transition"
            >
              {isFullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
              {isFullscreen ? 'Exit Fullscreen' : 'Fullscreen Lock'}
            </button>

            {/* Show Exit Lock ONLY when user switches to fullscreen */}
            {isFullscreen && (
              <button
                type="button"
                onClick={exitLock}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-full bg-rose-50/90 hover:bg-rose-100 text-rose-700 border border-rose-200 text-sm font-semibold backdrop-blur-sm transition"
              >
                <LogOut className="w-4 h-4" /> Exit Lock
              </button>
            )}

            {!running && secondsLeft !== totalSeconds && (
              <button
                type="button"
                onClick={() => setSecondsLeft(totalSeconds)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-full bg-white/80 hover:bg-white text-slate-700 border border-slate-900/15 text-sm font-semibold backdrop-blur-sm"
              >
                <RotateCcw className="w-4 h-4" /> Reset
              </button>
            )}
          </div>

          {statusMsg && (
            <div className="mt-4 text-xs text-emerald-800 bg-emerald-50/95 border border-emerald-200 rounded-xl px-4 py-2.5 max-w-md text-center font-medium backdrop-blur-sm">
              {statusMsg}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
