import React, { useEffect, useMemo, useState } from 'react'
import { Zap, Keyboard, CheckCircle2, XCircle, RotateCcw, RefreshCw } from 'lucide-react'
import { getTodayISO } from '../lib/supabase'
import { getFallbackDrill } from '../data/fallbackDrill'

export default function DrillDestView() {
  const today = getTodayISO()
  const [subTab, setSubTab] = useState('drill') // drill | dest
  const [drill, setDrill] = useState(() => getFallbackDrill(today))
  const [loading, setLoading] = useState(false)
  const [answers, setAnswers] = useState({})
  const [showResults, setShowResults] = useState(false)

  // DEST Typing Simulator state
  const [durationMin, setDurationMin] = useState(5)
  const [timeLeft, setTimeLeft] = useState(5 * 60)
  const [typingActive, setTypingActive] = useState(false)
  const [typed, setTyped] = useState('')
  const [finished, setFinished] = useState(false)

  async function fetchDailyDrill() {
    setLoading(true)
    try {
      const res = await fetch(`/api/daily-drill?date=${today}`)
      if (res.ok) {
        const data = await res.json()
        if (data?.questions?.length && data?.destPassage?.text) {
          setDrill(data)
          setAnswers({})
          setShowResults(false)
        }
      }
    } catch {
      // Fall back silently to built-in bank when API endpoint is not deployed yet
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    fetchDailyDrill()
  }, [])

  useEffect(() => {
    if (!typingActive) return
    const timer = setInterval(() => {
      setTimeLeft((prev) => {
        if (prev <= 1) {
          clearInterval(timer)
          setTypingActive(false)
          setFinished(true)
          return 0
        }
        return prev - 1
      })
    }, 1000)
    return () => clearInterval(timer)
  }, [typingActive])

  const targetText = drill.destPassage.text
  const stats = useMemo(() => {
    const elapsedMin = Math.max((durationMin * 60 - timeLeft) / 60, 1 / 60)
    const wordsTyped = typed.trim() ? typed.trim().split(/\s+/).length : 0
    const wpm = typingActive || finished ? Math.round(wordsTyped / elapsedMin) : 0
    let correctChars = 0
    for (let i = 0; i < typed.length; i++) {
      if (typed[i] === targetText[i]) correctChars++
    }
    const accuracy = typed.length ? Math.round((correctChars / typed.length) * 100) : 100
    return { wpm, accuracy, chars: typed.length, errors: typed.length - correctChars }
  }, [typed, targetText, durationMin, timeLeft, typingActive, finished])

  function resetDest(mins = durationMin) {
    setDurationMin(mins)
    setTimeLeft(mins * 60)
    setTypingActive(false)
    setFinished(false)
    setTyped('')
  }

  function handleTyping(val) {
    if (finished) return
    if (!typingActive && val.length > 0) setTypingActive(true)
    setTyped(val)
    if (val.length >= targetText.length) {
      setTypingActive(false)
      setFinished(true)
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2">
        <div>
          <h2 className="text-2xl font-bold text-slate-900">Daily Drill &amp; DEST Simulator</h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Date: <b>{drill.date}</b> · Source: <span className="font-medium text-indigo-700">{drill.sourceLabel}</span>
          </p>
        </div>
        <button
          onClick={fetchDailyDrill}
          disabled={loading}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} /> Refresh Today’s Set
        </button>
      </div>

      <div className="inline-flex rounded-xl bg-slate-200/70 p-1 text-sm font-semibold">
        <button
          onClick={() => setSubTab('drill')}
          className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg transition ${
            subTab === 'drill' ? 'bg-white shadow text-slate-900' : 'text-slate-600'
          }`}
        >
          <Zap className="w-4 h-4 text-amber-500" /> Mixed Daily Drill
        </button>
        <button
          onClick={() => setSubTab('dest')}
          className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg transition ${
            subTab === 'dest' ? 'bg-white shadow text-slate-900' : 'text-slate-600'
          }`}
        >
          <Keyboard className="w-4 h-4 text-indigo-600" /> DEST Typing Simulator
        </button>
      </div>

      {subTab === 'drill' ? (
        <div className="space-y-4">
          {drill.questions.map((q, idx) => {
            const picked = answers[q.id]
            const isCorrect = picked === q.answerIndex
            return (
              <div key={q.id} className="card p-5 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="font-semibold text-indigo-700 bg-indigo-50 px-2.5 py-0.5 rounded-full">
                    Q{idx + 1} · {q.subject} ({q.chapter})
                  </span>
                  <span className="text-slate-500">Source: {q.source}</span>
                </div>
                <p className="text-sm font-medium text-slate-900 leading-relaxed">{q.question}</p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {q.options.map((opt, oi) => {
                    let cls = 'border-slate-200 hover:bg-slate-50 text-slate-800'
                    if (showResults) {
                      if (oi === q.answerIndex) cls = 'border-emerald-500 bg-emerald-50 text-emerald-800 font-semibold'
                      else if (picked === oi) cls = 'border-rose-400 bg-rose-50 text-rose-700'
                    } else if (picked === oi) {
                      cls = 'border-indigo-500 bg-indigo-50 text-indigo-800 font-semibold'
                    }
                    return (
                      <button
                        key={oi}
                        onClick={() => !showResults && setAnswers((a) => ({ ...a, [q.id]: oi }))}
                        className={`text-left text-sm px-3.5 py-2 rounded-xl border transition ${cls}`}
                      >
                        <span className="font-mono text-xs mr-2">{String.fromCharCode(65 + oi)}.</span>
                        {opt}
                      </button>
                    )
                  })}
                </div>
                {showResults && (
                  <div className={`text-xs rounded-xl p-3 flex items-start gap-2 ${isCorrect ? 'bg-emerald-50 text-emerald-800' : 'bg-amber-50 text-amber-900'}`}>
                    {isCorrect ? <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" /> : <XCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-600" />}
                    <span>{q.explanation}</span>
                  </div>
                )}
              </div>
            )
          })}

          <div className="flex justify-end gap-3">
            {showResults && (
              <button
                onClick={() => { setAnswers({}); setShowResults(false) }}
                className="px-4 py-2 rounded-xl border border-slate-300 bg-white text-sm font-semibold text-slate-700"
              >
                Retry
              </button>
            )}
            <button
              onClick={() => setShowResults(true)}
              className="px-5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold"
            >
              Check Answers
            </button>
          </div>
        </div>
      ) : (
        <div className="card p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="font-semibold text-slate-900">{drill.destPassage.title}</h3>
              <p className="text-xs text-slate-500">Source: {drill.destPassage.source}</p>
            </div>
            <div className="flex items-center gap-2">
              {[2, 5, 10, 15].map((m) => (
                <button
                  key={m}
                  onClick={() => resetDest(m)}
                  className={`px-2.5 py-1 rounded-lg text-xs font-semibold border ${
                    durationMin === m ? 'bg-indigo-600 text-white border-indigo-600' : 'bg-white text-slate-600 border-slate-200'
                  }`}
                >
                  {m}m
                </button>
              ))}
              <button onClick={() => resetDest(durationMin)} className="p-1.5 rounded-lg border border-slate-200 text-slate-500 hover:bg-slate-50" title="Reset">
                <RotateCcw className="w-4 h-4" />
              </button>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-center">
            <div className="bg-slate-50 rounded-xl p-3">
              <div className="text-xs text-slate-500">Timer</div>
              <div className="font-mono text-xl font-bold text-slate-900">
                {String(Math.floor(timeLeft / 60)).padStart(2, '0')}:{String(timeLeft % 60).padStart(2, '0')}
              </div>
            </div>
            <div className="bg-indigo-50 rounded-xl p-3">
              <div className="text-xs text-indigo-600">Speed</div>
              <div className="text-xl font-bold text-indigo-700">{stats.wpm} WPM</div>
            </div>
            <div className="bg-emerald-50 rounded-xl p-3">
              <div className="text-xs text-emerald-700">Accuracy</div>
              <div className="text-xl font-bold text-emerald-700">{stats.accuracy}%</div>
            </div>
            <div className="bg-rose-50 rounded-xl p-3">
              <div className="text-xs text-rose-600">Errors</div>
              <div className="text-xl font-bold text-rose-700">{stats.errors}</div>
            </div>
          </div>

          <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 font-mono text-sm leading-relaxed select-none">
            {targetText.split('').map((ch, i) => {
              let cls = 'text-slate-500'
              if (i < typed.length) {
                cls = typed[i] === ch ? 'text-emerald-700 bg-emerald-100/70' : 'text-rose-700 bg-rose-200/80'
              } else if (i === typed.length) {
                cls = 'text-slate-900 underline decoration-indigo-600 decoration-2'
              }
              return (
                <span key={i} className={cls}>
                  {ch}
                </span>
              )
            })}
          </div>

          <textarea
            rows={5}
            value={typed}
            onChange={(e) => handleTyping(e.target.value)}
            disabled={finished}
            placeholder="Start typing the passage above — the timer begins automatically on your first keystroke..."
            className="w-full rounded-xl border border-slate-300 p-4 font-mono text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500 disabled:bg-slate-100"
          />

          {finished && (
            <div className="bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-xl p-3 text-sm font-medium text-center">
              Time complete! Final score: <b>{stats.wpm} WPM</b> · <b>{stats.accuracy}% accuracy</b> ({stats.errors} errors).
            </div>
          )}
        </div>
      )}
    </div>
  )
}
