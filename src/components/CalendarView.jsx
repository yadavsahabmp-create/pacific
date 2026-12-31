import React, { useEffect, useMemo, useState } from 'react'
import {
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Clock,
  Flame,
  ClipboardList,
  AlertTriangle,
  PlaySquare,
  CheckCircle2,
  Circle,
  Loader2,
} from 'lucide-react'
import { supabase, getTodayISO } from '../lib/supabase'

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']

function buildMonthGrid(year, month) {
  const first = new Date(year, month, 1)
  const daysInMonth = new Date(year, month + 1, 0).getDate()
  const leadingBlanks = first.getDay()
  const label = first.toLocaleDateString('en-IN', { month: 'long', year: 'numeric' })
  const days = []
  for (let d = 1; d <= daysInMonth; d++) {
    const iso = `${year}-${String(month + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`
    days.push({ iso, day: d })
  }
  return { label, leadingBlanks, days }
}

function getHeatStyle(minutes) {
  if (minutes >= 180) return 'bg-emerald-600 text-white border-emerald-700'
  if (minutes >= 60) return 'bg-emerald-200 text-emerald-950 border-emerald-300'
  if (minutes > 0) return 'bg-emerald-50 text-emerald-900 border-emerald-200'
  return 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
}

function isMastered(it) {
  return typeof it.revision_stage === 'number' ? it.revision_stage >= 4 : Boolean(it.is_revised)
}

export default function CalendarView() {
  const todayISO = getTodayISO()
  const now = new Date()
  const [viewYear, setViewYear] = useState(now.getFullYear())
  const [viewMonth, setViewMonth] = useState(now.getMonth())
  const [selectedISO, setSelectedISO] = useState(todayISO)
  const [loading, setLoading] = useState(true)

  const [focusByDate, setFocusByDate] = useState({})
  const [mocksByDate, setMocksByDate] = useState({})
  const [lecturesByDate, setLecturesByDate] = useState({})
  const [dueByDate, setDueByDate] = useState({})

  useEffect(() => {
    let cancelled = false
    async function load() {
      setLoading(true)
      try {
        const { data: userRes } = await supabase.auth.getUser()
        const uid = userRes?.user?.id
        if (!uid) return

        const [fRes, mRes, lRes, rfRes] = await Promise.all([
          supabase
            .from('focus_sessions')
            .select('session_date, completed_minutes, status')
            .eq('user_id', uid),
          supabase
            .from('mock_logs')
            .select('id, label, mock_date, maths_marks, reasoning_marks, english_marks, gk_marks, total_marks')
            .eq('user_id', uid),
          supabase
            .from('lectures')
            .select('id, lecture_date, title, channel_name, is_watched')
            .eq('user_id', uid),
          supabase
            .from('red_flag_items')
            .select('id, subject, chapter, notes, next_review_date, revision_stage, is_revised')
            .eq('user_id', uid),
        ])

        if (cancelled) return

        const fMap = {}
        for (const r of fRes.data || []) {
          const d = r.session_date
          if (!d) continue
          if (!fMap[d]) fMap[d] = { minutes: 0, count: 0 }
          fMap[d].minutes += Number(r.completed_minutes || 0)
          fMap[d].count += 1
        }

        const mMap = {}
        for (const m of mRes.data || []) {
          const d = m.mock_date
          if (!d) continue
          if (!mMap[d]) mMap[d] = []
          mMap[d].push(m)
        }

        const lMap = {}
        for (const l of lRes.data || []) {
          const d = l.lecture_date
          if (!d) continue
          if (!lMap[d]) lMap[d] = []
          lMap[d].push(l)
        }

        const rMap = {}
        for (const rf of rfRes.data || []) {
          if (isMastered(rf)) continue
          const d = rf.next_review_date || todayISO
          if (!rMap[d]) rMap[d] = []
          rMap[d].push(rf)
        }

        setFocusByDate(fMap)
        setMocksByDate(mMap)
        setLecturesByDate(lMap)
        setDueByDate(rMap)
      } finally {
        if (!cancelled) setLoading(false)
      }
    }
    load()
    return () => {
      cancelled = true
    }
  }, [todayISO])

  const monthGrid = useMemo(() => buildMonthGrid(viewYear, viewMonth), [viewYear, viewMonth])

  const monthSummary = useMemo(() => {
    let totalMin = 0
    let activeDays = 0
    let mocksCount = 0
    let dueCount = 0
    for (const d of monthGrid.days) {
      const f = focusByDate[d.iso]
      if (f && f.minutes > 0) {
        totalMin += f.minutes
        activeDays += 1
      }
      mocksCount += (mocksByDate[d.iso] || []).length
      dueCount += (dueByDate[d.iso] || []).length
    }
    return {
      totalHrs: (totalMin / 60).toFixed(1),
      activeDays,
      mocksCount,
      dueCount,
    }
  }, [monthGrid, focusByDate, mocksByDate, dueByDate])

  function prevMonth() {
    if (viewMonth === 0) {
      setViewYear((y) => y - 1)
      setViewMonth(11)
    } else {
      setViewMonth((m) => m - 1)
    }
  }

  function nextMonth() {
    if (viewYear >= 2027 && viewMonth >= 11) return
    if (viewMonth === 11) {
      setViewYear((y) => y + 1)
      setViewMonth(0)
    } else {
      setViewMonth((m) => m + 1)
    }
  }

  function jumpToday() {
    const t = new Date()
    setViewYear(t.getFullYear())
    setViewMonth(t.getMonth())
    setSelectedISO(todayISO)
  }

  const selFocus = focusByDate[selectedISO] || { minutes: 0, count: 0 }
  const selMocks = mocksByDate[selectedISO] || []
  const selLectures = lecturesByDate[selectedISO] || []
  const selDue = dueByDate[selectedISO] || []
  const selWatched = selLectures.filter((l) => l.is_watched).length

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-2xl font-bold text-slate-900 flex items-center gap-2">
            <CalendarDays className="w-6 h-6 text-indigo-600" /> Study Proof &amp; Revision Radar
          </h2>
          <p className="text-sm text-slate-500">
            Zero manual typing — Focus heat, Mock scores, Lectures &amp; upcoming 3/7/21-day Red Flag revisions synced automatically.
          </p>
        </div>
        <button
          type="button"
          onClick={jumpToday}
          className="px-3.5 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold transition"
        >
          Jump to Today
        </button>
      </div>

      {/* Month KPI Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <SummaryCard icon={Clock} label="Month Focus" value={`${monthSummary.totalHrs} hrs`} color="text-emerald-700" />
        <SummaryCard icon={Flame} label="Active Days" value={`${monthSummary.activeDays}d`} color="text-orange-600" />
        <SummaryCard icon={ClipboardList} label="Mocks Given" value={`${monthSummary.mocksCount}`} color="text-indigo-700" />
        <SummaryCard icon={AlertTriangle} label="Revisions Scheduled" value={`${monthSummary.dueCount}`} color="text-amber-600" />
      </div>

      {/* Main Layout: Calendar Grid + Selected Date Drawer */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        {/* Calendar Grid */}
        <div className="lg:col-span-2 card p-4 sm:p-5 space-y-4">
          <div className="flex items-center justify-between">
            <button
              type="button"
              onClick={prevMonth}
              className="p-2 rounded-xl border border-slate-200 hover:bg-slate-50 text-slate-600"
              aria-label="Previous month"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <div className="text-base font-bold text-slate-900 flex items-center gap-2">
              {monthGrid.label}
              {loading && <Loader2 className="w-3.5 h-3.5 animate-spin text-indigo-600" />}
            </div>
            <button
              type="button"
              onClick={nextMonth}
              disabled={viewYear >= 2027 && viewMonth >= 11}
              className="p-2 rounded-xl border border-slate-200 hover:bg-slate-50 text-slate-600 disabled:opacity-40"
              aria-label="Next month"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>

          <div className="grid grid-cols-7 gap-1.5 text-center">
            {WEEKDAYS.map((w) => (
              <div key={w} className="text-[11px] font-bold uppercase tracking-wider text-slate-400 py-1">
                {w}
              </div>
            ))}

            {Array.from({ length: monthGrid.leadingBlanks }).map((_, i) => (
              <div key={`b-${i}`} className="h-16 sm:h-20" />
            ))}

            {monthGrid.days.map((d) => {
              const f = focusByDate[d.iso]
              const mins = f?.minutes || 0
              const mocks = mocksByDate[d.iso] || []
              const due = dueByDate[d.iso] || []
              const lecs = lecturesByDate[d.iso] || []
              const isToday = d.iso === todayISO
              const isSelected = d.iso === selectedISO

              return (
                <button
                  key={d.iso}
                  type="button"
                  onClick={() => setSelectedISO(d.iso)}
                  className={`h-16 sm:h-20 rounded-xl border p-1.5 flex flex-col justify-between text-left transition ${getHeatStyle(
                    mins
                  )} ${isSelected ? 'ring-2 ring-indigo-600 ring-offset-1' : ''} ${
                    isToday && !isSelected ? 'ring-2 ring-slate-900/40' : ''
                  }`}
                >
                  <div className="flex items-center justify-between w-full">
                    <span className="text-xs font-bold leading-none">{d.day}</span>
                    {lecs.length > 0 && (
                      <span
                        className={`w-1.5 h-1.5 rounded-full ${
                          mins >= 180 ? 'bg-white' : 'bg-rose-500'
                        }`}
                        title={`${lecs.length} lecture(s)`}
                      />
                    )}
                  </div>

                  <div className="flex flex-col gap-0.5 w-full overflow-hidden">
                    {mins > 0 && (
                      <span className={`text-[9px] font-bold leading-tight truncate ${mins >= 180 ? 'text-emerald-50' : 'text-emerald-800'}`}>
                        {mins >= 60 ? `${(mins / 60).toFixed(1)}h` : `${Math.round(mins)}m`}
                      </span>
                    )}
                    {mocks.length > 0 && (
                      <span className="text-[9px] font-bold px-1 rounded bg-indigo-600 text-white leading-tight truncate w-fit">
                        M:{Number(mocks[0].total_marks || 0).toFixed(0)}
                      </span>
                    )}
                    {due.length > 0 && (
                      <span className="text-[9px] font-bold px-1 rounded bg-amber-500 text-white leading-tight truncate w-fit">
                        {due.length} due
                      </span>
                    )}
                  </div>
                </button>
              )
            })}
          </div>

          {/* Legend */}
          <div className="flex flex-wrap items-center gap-3 pt-2 border-t border-slate-100 text-[10px] font-semibold text-slate-500">
            <span className="inline-flex items-center gap-1"><span className="w-3 h-3 rounded bg-emerald-50 border border-emerald-200" /> &lt;1h</span>
            <span className="inline-flex items-center gap-1"><span className="w-3 h-3 rounded bg-emerald-200 border border-emerald-300" /> 1–3h</span>
            <span className="inline-flex items-center gap-1"><span className="w-3 h-3 rounded bg-emerald-600" /> 3h+</span>
            <span className="inline-flex items-center gap-1"><span className="px-1 rounded bg-indigo-600 text-white">M</span> Mock Score</span>
            <span className="inline-flex items-center gap-1"><span className="px-1 rounded bg-amber-500 text-white">due</span> Spaced Revision</span>
          </div>
        </div>

        {/* Selected Date Snapshot Panel */}
        <div className="card p-5 space-y-4 h-fit">
          <div className="border-b border-slate-100 pb-3">
            <div className="text-[11px] font-bold uppercase tracking-wider text-indigo-600">
              {selectedISO === todayISO ? 'Today Snapshot' : selectedISO > todayISO ? 'Upcoming Load' : 'Daily Study Proof'}
            </div>
            <h3 className="text-lg font-bold text-slate-900 mt-0.5">
              {new Date(`${selectedISO}T00:00:00`).toLocaleDateString('en-IN', {
                weekday: 'long',
                day: 'numeric',
                month: 'short',
                year: 'numeric',
              })}
            </h3>
          </div>

          {/* Focus */}
          <div className="rounded-xl bg-emerald-50/70 border border-emerald-100 p-3 flex items-center justify-between">
            <div className="flex items-center gap-2 text-xs font-semibold text-emerald-900">
              <Clock className="w-4 h-4 text-emerald-600" /> Focus Locked
            </div>
            <div className="text-sm font-bold text-emerald-900 tabular-nums">
              {Math.round(selFocus.minutes)} min
              <span className="text-[10px] font-medium text-emerald-700 ml-1">({selFocus.count} sess.)</span>
            </div>
          </div>

          {/* Mocks */}
          <div className="space-y-1.5">
            <div className="text-xs font-bold text-slate-700 flex items-center gap-1.5">
              <ClipboardList className="w-3.5 h-3.5 text-indigo-600" /> Mocks ({selMocks.length})
            </div>
            {selMocks.length === 0 ? (
              <div className="text-xs text-slate-400">No mock logged on this date.</div>
            ) : (
              selMocks.map((m) => (
                <div key={m.id} className="rounded-xl bg-indigo-50/60 border border-indigo-100 p-2.5 text-xs space-y-0.5">
                  <div className="flex items-center justify-between font-bold text-slate-900">
                    <span className="truncate pr-2">{m.label}</span>
                    <span className="text-indigo-700 shrink-0">{m.total_marks}</span>
                  </div>
                  <div className="text-[11px] text-slate-600">
                    M {m.maths_marks} · R {m.reasoning_marks} · E {m.english_marks} · GK {m.gk_marks}
                  </div>
                </div>
              ))
            )}
          </div>

          {/* Lectures */}
          <div className="space-y-1.5">
            <div className="text-xs font-bold text-slate-700 flex items-center justify-between">
              <span className="inline-flex items-center gap-1.5">
                <PlaySquare className="w-3.5 h-3.5 text-rose-500" /> Lectures
              </span>
              <span className="text-[11px] text-slate-500 font-semibold">{selWatched}/{selLectures.length} done</span>
            </div>
            {selLectures.length === 0 ? (
              <div className="text-xs text-slate-400">No lectures scheduled for this date.</div>
            ) : (
              <ul className="space-y-1 max-h-36 overflow-y-auto pr-1">
                {selLectures.map((l) => (
                  <li key={l.id} className="flex items-start gap-1.5 text-xs text-slate-700">
                    {l.is_watched ? (
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0 mt-0.5" />
                    ) : (
                      <Circle className="w-3.5 h-3.5 text-slate-300 shrink-0 mt-0.5" />
                    )}
                    <span className={`line-clamp-1 ${l.is_watched ? 'line-through text-slate-400' : ''}`}>{l.title}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>

          {/* Spaced Revisions Due */}
          <div className="space-y-1.5">
            <div className="text-xs font-bold text-slate-700 flex items-center gap-1.5">
              <AlertTriangle className="w-3.5 h-3.5 text-amber-500" /> Spaced Revisions Due ({selDue.length})
            </div>
            {selDue.length === 0 ? (
              <div className="text-xs text-slate-400">No Red Flag revisions scheduled for this date.</div>
            ) : (
              <ul className="space-y-1.5 max-h-40 overflow-y-auto pr-1">
                {selDue.map((rf) => (
                  <li key={rf.id} className="rounded-lg bg-amber-50/70 border border-amber-200 px-2.5 py-1.5 text-xs">
                    <div className="font-semibold text-slate-800 truncate">{rf.chapter || 'General'}</div>
                    <div className="text-[10px] text-amber-800">
                      {rf.subject} · Stage {typeof rf.revision_stage === 'number' ? rf.revision_stage : 0}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}

function SummaryCard({ icon: Icon, label, value, color }) {
  return (
    <div className="card p-3.5">
      <div className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-500">
        <Icon className={`w-3.5 h-3.5 ${color}`} /> {label}
      </div>
      <div className="text-lg font-bold text-slate-900 mt-1 tabular-nums">{value}</div>
    </div>
  )
}
