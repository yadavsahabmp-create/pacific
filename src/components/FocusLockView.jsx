import React, { useEffect, useRef, useState } from 'react'
import { Flame, Maximize2, Pause, Play, LogOut, RotateCcw } from 'lucide-react'
import { supabase, getTodayISO } from '../lib/supabase'

const PRESETS = [17, 26, 43, 63, 97, 123]

function formatTime(totalSeconds) {
  const m = Math.floor(totalSeconds / 60)
  const s = totalSeconds % 60
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`
}

export default function FocusLockView({ streak, focusSessions, onRefresh }) {
  const [minutes, setMinutes] = useState(26)
  const [customMin, setCustomMin] = useState('')
  const [secondsLeft, setSecondsLeft] = useState(26 * 60)
  const [running, setRunning] = useState(false)
  const [isFullscreen, setIsFullscreen] = useState(false)
  const [statusMsg, setStatusMsg] = useState('')
  const containerRef = useRef(null)

  useEffect(() => {
    if (!running) return
    const timer = setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          clearInterval(timer)
          setRunning(false)
          saveSession(minutes, minutes, 'completed')
          return 0
        }
        return prev - 1
      })
    }, 1000)
    return () => clearInterval(timer)
  }, [running, minutes])

  useEffect(() => {
    function onFsChange() {
      setIsFullscreen(Boolean(document.fullscreenElement))
    }
    document.addEventListener('fullscreenchange', onFsChange)
    return () => document.removeEventListener('fullscreenchange', onFsChange)
  }, [])

  async function saveSession(planned, completed, status) {
    const { error } = await supabase.from('focus_sessions').insert({
      session_date: getTodayISO(),
      planned_minutes: planned,
      completed_minutes: Number(completed.toFixed(2)),
      status,
    })
    if (!error) {
      setStatusMsg(
        status === 'completed'
          ? `Session completed! ${planned} min logged — your daily consistency streak is updated.`
          : `Exited early (${completed.toFixed(1)} min logged). Take care of the emergency and return when ready.`
      )
      await onRefresh()
    }
  }

  function selectPreset(m) {
    if (running) return
    setMinutes(m)
    setSecondsLeft(m * 60)
    setStatusMsg('')
  }

  function applyCustom(e) {
    e.preventDefault()
    const val = Math.max(1, Math.min(360, parseInt(customMin, 10) || 0))
    if (!val) return
    setMinutes(val)
    setSecondsLeft(val * 60)
    setCustomMin('')
    setStatusMsg('')
  }

  async function enterFullscreen() {
    try {
      if (containerRef.current && !document.fullscreenElement) {
        await containerRef.current.requestFullscreen()
      }
    } catch {
      // Ignore if blocked by browser
    }
  }

  async function exitLock() {
    const elapsedMin = Math.max(0, (minutes * 60 - secondsLeft) / 60)
    setRunning(false)
    if (document.fullscreenElement) {
      await document.exitFullscreen().catch(() => {})
    }
    if (elapsedMin >= 0.5) {
      await saveSession(minutes, elapsedMin, 'exited_early')
    }
    setSecondsLeft(minutes * 60)
  }

  const todayMinutes = focusSessions
    .filter((s) => s.session_date === getTodayISO())
    .reduce((acc, s) => acc + Number(s.completed_minutes || 0), 0)

  const progressPct = minutes > 0 ? Math.min(100, ((minutes * 60 - secondsLeft) / (minutes * 60)) * 100) : 0

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2">
        <div>
          <h2 className="text-2xl font-bold text-slate-900">Focus Lock (Consistency Counter)</h2>
          <p className="text-sm text-slate-500">
            Designed for daily consistency, not a forced OS lock. Emergency Pause and Exit are always available.
          </p>
        </div>
        <div className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-orange-50 border border-orange-200 text-orange-700 font-semibold text-sm">
          <Flame className="w-4 h-4" /> Streak: {streak} day{streak === 1 ? '' : 's'}
        </div>
      </div>

     <div
     ref={containerRef}
     className={`p-8 flex flex-col items-center justify-center space-y-6 transition ${
       isFullscreen
         ? 'bg-slate-950 text-white border-0 rounded-none min-h-screen w-screen'
         : 'bg-white border border-slate-200 rounded-2xl shadow-sm'
     }`}
   >
        <div className="flex flex-wrap justify-center gap-2">
          {PRESETS.map((p) => (
            <button
              key={p}
              disabled={running}
              onClick={() => selectPreset(p)}
              className={`px-3.5 py-1.5 rounded-xl text-sm font-semibold border transition ${
                minutes === p
                  ? 'bg-indigo-600 text-white border-indigo-600'
                  : isFullscreen
                  ? 'bg-slate-800 text-slate-200 border-slate-700'
                  : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
              } disabled:opacity-50`}
            >
              {p} min
            </button>
          ))}
        </div>

        {!running && !isFullscreen && (
          <form onSubmit={applyCustom} className="flex items-center gap-2">
            <input
              type="number"
              min="1"
              max="360"
              value={customMin}
              onChange={(e) => setCustomMin(e.target.value)}
              placeholder="Custom mins"
              className="w-32 rounded-xl border border-slate-300 px-3 py-1.5 text-sm text-slate-900"
            />
            <button type="submit" className="px-3 py-1.5 rounded-xl bg-slate-900 text-white text-xs font-semibold">
              Set
            </button>
          </form>
        )}

        <div className="text-center space-y-3 w-full max-w-md">
          <div className={`font-mono text-7xl sm:text-8xl font-bold tracking-tight ${isFullscreen ? 'text-white' : 'text-slate-900'}`}>
            {formatTime(secondsLeft)}
          </div>
          <div className={`w-full h-2 rounded-full overflow-hidden ${isFullscreen ? 'bg-slate-800' : 'bg-slate-100'}`}>
            <div className="h-full bg-indigo-600 transition-all duration-500" style={{ width: `${progressPct}%` }} />
          </div>
          <p className={`text-xs ${isFullscreen ? 'text-slate-400' : 'text-slate-500'}`}>
            Focused today: <b>{todayMinutes.toFixed(0)} min</b>
          </p>
        </div>

        <div className="flex flex-wrap justify-center gap-3">
          <button
            onClick={() => { setRunning((r) => !r); setStatusMsg('') }}
            className="inline-flex items-center gap-2 px-6 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold transition"
          >
            {running ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
            {running ? 'Pause' : 'Start Focus'}
          </button>

          {!isFullscreen && (
            <button
              onClick={enterFullscreen}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-sm font-semibold transition"
            >
              <Maximize2 className="w-4 h-4" /> Full Screen
            </button>
          )}

          <button
            onClick={exitLock}
            className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-semibold border transition ${
              isFullscreen
                ? 'border-rose-500/50 text-rose-300 hover:bg-rose-950'
                : 'border-rose-200 text-rose-600 bg-rose-50 hover:bg-rose-100'
            }`}
          >
            <LogOut className="w-4 h-4" /> Exit Lock
          </button>

          {!running && secondsLeft !== minutes * 60 && (
            <button
              onClick={() => setSecondsLeft(minutes * 60)}
              className="inline-flex items-center gap-2 px-3 py-2.5 rounded-xl text-slate-500 hover:bg-slate-100 text-sm"
            >
              <RotateCcw className="w-4 h-4" /> Reset
            </button>
          )}
        </div>

        {statusMsg && (
          <div className="text-xs text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-xl px-4 py-2.5 max-w-md text-center">
            {statusMsg}
          </div>
        )}
      </div>
    </div>
  )
}
