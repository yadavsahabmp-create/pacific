import React, { useEffect, useMemo, useState } from 'react'
import { X, Printer, Loader2, Flame, Clock, BookOpen, ClipboardList, AlertTriangle, PlayCircle } from 'lucide-react'
import { supabase } from '../lib/supabase'

function isoDaysAgo(days) {
  const d = new Date()
  d.setDate(d.getDate() - days)
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}

function shortDate(iso) {
  try {
    return new Date(`${iso}T00:00:00`).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })
  } catch {
    return iso
  }
}

export default function WeeklyReportModal({ user, profileInfo, streak = 0, onClose }) {
  const [days, setDays] = useState(7)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [data, setData] = useState({
    focusRows: [],
    mocks: [],
    redFlags: [],
    lectures: [],
    syllabusDone: 0,
    syllabusTotal: 101,
  })

  const startDate = useMemo(() => isoDaysAgo(days - 1), [days])
  const endDate = useMemo(() => isoDaysAgo(0), [])

  useEffect(() => {
    if (!user?.id) return
    let cancelled = false
    async function load() {
      setLoading(true)
      setError('')
      try {
        const [fRes, mRes, rfRes, lRes, sDoneRes, sTotRes] = await Promise.all([
          supabase
            .from('focus_sessions')
            .select('session_date, completed_minutes, status')
            .eq('user_id', user.id)
            .gte('session_date', startDate)
            .order('session_date', { ascending: true }),
          supabase
            .from('mock_logs')
            .select('label, mock_date, maths_marks, reasoning_marks, english_marks, gk_marks, total_marks')
            .eq('user_id', user.id)
            .gte('mock_date', startDate)
            .order('mock_date', { ascending: false }),
          supabase
            .from('red_flag_items')
            .select('chapter, subject, is_resolved, next_revision_date')
            .eq('user_id', user.id),
          supabase
            .from('lectures')
            .select('lecture_date, is_watched')
            .eq('user_id', user.id)
            .gte('lecture_date', startDate),
          supabase
            .from('syllabus_progress')
            .select('id', { count: 'exact', head: true })
            .eq('user_id', user.id)
            .eq('is_completed', true),
          supabase.from('master_syllabus').select('id', { count: 'exact', head: true }),
        ])
        if (cancelled) return
        setData({
          focusRows: fRes.data || [],
          mocks: mRes.data || [],
          redFlags: rfRes.data || [],
          lectures: lRes.data || [],
          syllabusDone: sDoneRes.count || 0,
          syllabusTotal: sTotRes.count || 101,
        })
      } catch (e) {
        if (!cancelled) setError('Could not load report data.')
      } finally {
        if (!cancelled) setLoading(false)
      }
    }
    load()
    return () => {
      cancelled = true
    }
  }, [user?.id, startDate])

  // Daily focus bars
  const dailyFocus = useMemo(() => {
    const map = {}
    for (let i = days - 1; i >= 0; i--) {
      map[isoDaysAgo(i)] = 0
    }
    for (const r of data.focusRows) {
      const d = r.session_date
      if (d in map) map[d] += Number(r.completed_minutes || 0)
    }
    return Object.entries(map).map(([date, minutes]) => ({
      date,
      label: shortDate(date),
      minutes: Math.round(minutes),
    }))
  }, [data.focusRows, days])

  const maxMinutes = Math.max(60, ...dailyFocus.map((d) => d.minutes))
  const totalFocusMin = dailyFocus.reduce((a, b) => a + b.minutes, 0)
  const totalFocusHrs = (totalFocusMin / 60).toFixed(1)

  const avgMock = useMemo(() => {
    if (!data.mocks.length) return null
    const sum = data.mocks.reduce((a, m) => a + Number(m.total_marks || 0), 0)
    return (sum / data.mocks.length).toFixed(1)
  }, [data.mocks])

  const watchedLectures = data.lectures.filter((l) => l.is_watched).length

  const weakChapters = useMemo(() => {
    const counts = {}
    let dueCount = 0
    const today = endDate
    for (const r of data.redFlags) {
      if (!r.is_resolved) {
        const key = `${r.chapter || 'General'} (${r.subject || 'Misc'})`
        counts[key] = (counts[key] || 0) + 1
        if (r.next_revision_date && r.next_revision_date <= today) dueCount++
      }
    }
    const top = Object.entries(counts)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 6)
    return { top, dueCount, openTotal: data.redFlags.filter((r) => !r.is_resolved).length }
  }, [data.redFlags, endDate])

  const displayName = profileInfo?.display_name || String(user?.email || 'Student').split('@')[0]
  const handle = profileInfo?.handle ? `@${profileInfo.handle}` : ''

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-start justify-center p-3 sm:p-6 overflow-y-auto print:static print:bg-white print:p-0">
      <style>{`
        @media print {
          body * { visibility: hidden !important; }
          #pacific-weekly-report, #pacific-weekly-report * { visibility: visible !important; }
          #pacific-weekly-report {
            position: absolute !important;
            left: 0 !important;
            top: 0 !important;
            width: 100% !important;
            max-width: 100% !important;
            box-shadow: none !important;
            border: none !important;
            margin: 0 !important;
            padding: 16px !important;
          }
          .no-print { display: none !important; }
        }
      `}</style>

      <div
        id="pacific-weekly-report"
        className="w-full max-w-3xl bg-white rounded-3xl border border-slate-200 shadow-2xl p-5 sm:p-8 space-y-6 my-4"
      >
        {/* Top Controls (hidden when printing PDF) */}
        <div className="no-print flex flex-wrap items-center justify-between gap-2 pb-4 border-b border-slate-100">
          <div className="inline-flex bg-slate-100 p-1 rounded-xl gap-1">
            {[7, 14, 30].map((d) => (
              <button
                key={d}
                type="button"
                onClick={() => setDays(d)}
                className={`px-3 py-1 rounded-lg text-xs font-semibold transition ${
                  days === d ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Last {d} Days
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => window.print()}
              disabled={loading}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold disabled:opacity-50"
            >
              <Printer className="w-3.5 h-3.5" /> Download / Print PDF
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-2 rounded-xl border border-slate-200 text-slate-500 hover:bg-slate-50"
              aria-label="Close report"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Report Header */}
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-200 pb-4">
          <div className="space-y-1">
            <img src="/pacific-logo.png" alt="Pacific" className="h-9 w-auto object-contain" />
            <div className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              {days}-Day Study Performance Report
            </div>
          </div>
          <div className="text-left sm:text-right text-xs text-slate-600 space-y-0.5">
            <div className="text-sm font-bold text-slate-900">
              {displayName} {handle && <span className="text-slate-500 font-medium">({handle})</span>}
            </div>
            <div>
              Period: <b>{shortDate(startDate)}</b> – <b>{shortDate(endDate)}</b>
            </div>
            <div>Generated: {new Date().toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}</div>
          </div>
        </div>

        {loading ? (
          <div className="py-16 flex items-center justify-center gap-2 text-slate-500 text-sm">
            <Loader2 className="w-4 h-4 animate-spin" /> Building your study report...
          </div>
        ) : error ? (
          <div className="p-4 rounded-xl bg-rose-50 text-rose-700 text-xs font-medium">{error}</div>
        ) : (
          <div className="space-y-6">
            {/* KPI Summary Grid */}
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
              <Kpi icon={Clock} label="Total Focus" value={`${totalFocusHrs} hrs`} sub={`${totalFocusMin} min`} color="text-sky-700" />
              <Kpi icon={Flame} label="Current Streak" value={`${streak} days`} color="text-orange-600" />
              <Kpi icon={BookOpen} label="Syllabus Done" value={`${data.syllabusDone}/${data.syllabusTotal}`} sub={`${Math.round((data.syllabusDone / Math.max(data.syllabusTotal, 1)) * 100)}%`} color="text-emerald-700" />
              <Kpi icon={ClipboardList} label="Mocks Taken" value={`${data.mocks.length}`} sub={avgMock ? `Avg ${avgMock}` : 'None in period'} color="text-indigo-700" />
              <Kpi icon={PlayCircle} label="Lectures Watched" value={`${watchedLectures}/${data.lectures.length}`} color="text-rose-600" />
              <Kpi icon={AlertTriangle} label="Open Red Flags" value={`${weakChapters.openTotal}`} sub={`${weakChapters.dueCount} due for revision`} color="text-amber-600" />
            </div>

            {/* Daily Focus Bar Chart (SVG — crisp in PDF) */}
            <div className="rounded-2xl border border-slate-200 p-4 space-y-3">
              <div className="flex items-center justify-between">
                <h4 className="text-xs font-bold uppercase tracking-wider text-slate-600">
                  Daily Focus Minutes ({days}d)
                </h4>
                <span className="text-[11px] text-slate-500">Avg {Math.round(totalFocusMin / days)} min/day</span>
              </div>
              <div className="w-full overflow-x-auto">
                <svg
                  viewBox={`0 0 ${Math.max(dailyFocus.length * 46, 320)} 140`}
                  className="w-full h-36"
                  style={{ minWidth: days > 14 ? '620px' : '100%' }}
                >
                  {dailyFocus.map((d, idx) => {
                    const slotW = Math.max(dailyFocus.length * 46, 320) / dailyFocus.length
                    const barW = Math.min(28, slotW * 0.58)
                    const barH = Math.max(d.minutes > 0 ? 4 : 2, (d.minutes / maxMinutes) * 86)
                    const x = idx * slotW + (slotW - barW) / 2
                    const y = 104 - barH
                    return (
                      <g key={d.date}>
                        <rect
                          x={x}
                          y={y}
                          width={barW}
                          height={barH}
                          rx="4"
                          fill={d.minutes > 0 ? '#1d5a73' : '#e2e8f0'}
                        />
                        {d.minutes > 0 && (
                          <text
                            x={x + barW / 2}
                            y={y - 5}
                            textAnchor="middle"
                            fontSize="9"
                            fontWeight="700"
                            fill="#0f172a"
                          >
                            {d.minutes}
                          </text>
                        )}
                        {(days <= 14 || idx % 3 === 0 || idx === dailyFocus.length - 1) && (
                          <text
                            x={x + barW / 2}
                            y={122}
                            textAnchor="middle"
                            fontSize="9"
                            fill="#64748b"
                          >
                            {d.label}
                          </text>
                        )}
                      </g>
                    )
                  })}
                </svg>
              </div>
            </div>

            {/* Mock Log Breakdown Table */}
            <div className="rounded-2xl border border-slate-200 overflow-hidden">
              <div className="px-4 py-2.5 bg-slate-50 border-b border-slate-200 text-xs font-bold uppercase tracking-wider text-slate-600">
                Mock Scores in Selected Period
              </div>
              {data.mocks.length === 0 ? (
                <div className="p-4 text-xs text-slate-400">No mocks logged in this date range.</div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-xs text-left">
                    <thead className="bg-slate-50/70 text-slate-500 border-b border-slate-100">
                      <tr>
                        <th className="px-3 py-2 font-semibold">Date</th>
                        <th className="px-3 py-2 font-semibold">Mock</th>
                        <th className="px-2 py-2 text-right font-semibold">M</th>
                        <th className="px-2 py-2 text-right font-semibold">R</th>
                        <th className="px-2 py-2 text-right font-semibold">E</th>
                        <th className="px-2 py-2 text-right font-semibold">GK</th>
                        <th className="px-3 py-2 text-right font-bold">Total</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {data.mocks.map((m, i) => (
                        <tr key={`${m.label}-${i}`}>
                          <td className="px-3 py-2 text-slate-500 whitespace-nowrap">{shortDate(m.mock_date)}</td>
                          <td className="px-3 py-2 font-medium text-slate-800">{m.label}</td>
                          <td className="px-2 py-2 text-right tabular-nums text-slate-600">{m.maths_marks}</td>
                          <td className="px-2 py-2 text-right tabular-nums text-slate-600">{m.reasoning_marks}</td>
                          <td className="px-2 py-2 text-right tabular-nums text-slate-600">{m.english_marks}</td>
                          <td className="px-2 py-2 text-right tabular-nums text-slate-600">{m.gk_marks}</td>
                          <td className="px-3 py-2 text-right tabular-nums font-bold text-slate-900">{m.total_marks}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            {/* Top Weak Chapters */}
            <div className="rounded-2xl border border-slate-200 p-4 space-y-2.5">
              <div className="text-xs font-bold uppercase tracking-wider text-slate-600">
                Top Weak Chapters (Unresolved Red Flags)
              </div>
              {weakChapters.top.length === 0 ? (
                <div className="text-xs text-emerald-700 font-medium">No unresolved red flags right now — great consistency!</div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {weakChapters.top.map(([name, count]) => (
                    <div
                      key={name}
                      className="flex items-center justify-between px-3 py-2 rounded-xl bg-amber-50/70 border border-amber-200 text-xs"
                    >
                      <span className="font-medium text-slate-800 truncate pr-2">{name}</span>
                      <span className="font-bold text-amber-800 shrink-0">{count} flag{count === 1 ? '' : 's'}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  )
}

function Kpi({ icon: Icon, label, value, sub, color }) {
  return (
    <div className="rounded-2xl border border-slate-200 bg-slate-50/50 p-3.5">
      <div className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-500">
        <Icon className={`w-3.5 h-3.5 ${color}`} /> {label}
      </div>
      <div className="text-lg font-bold text-slate-900 mt-1 tabular-nums">{value}</div>
      {sub && <div className="text-[10px] text-slate-400 mt-0.5">{sub}</div>}
    </div>
  )
}
