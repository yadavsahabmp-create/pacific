import React, { useEffect, useMemo, useState } from 'react'
import {
  Flame,
  RefreshCw,
  CheckCircle2,
  Circle,
  BookOpen,
  PlaySquare,
  FileBarChart2,
  Clock,
  Eye,
} from 'lucide-react'
import { supabase, getTodayISO } from '../lib/supabase'

export default function StreakBoardSection({ userId }) {
  const [selectedDate, setSelectedDate] = useState(getTodayISO())
  const [board, setBoard] = useState([])
  const [boardLoading, setBoardLoading] = useState(false)
  const [boardError, setBoardError] = useState('')

  async function loadBoard(dateISO) {
    setBoardLoading(true)
    setBoardError('')
    try {
      const { data, error } = await supabase.rpc('get_group_daily_board', { p_date: dateISO })
      if (error) throw error
      setBoard(Array.isArray(data) ? data : [])
    } catch (err) {
      setBoardError(err?.message || 'Could not load streak panel.')
    } finally {
      setBoardLoading(false)
    }
  }

  useEffect(() => {
    loadBoard(selectedDate)
  }, [selectedDate])

  const totalGroupFocus = useMemo(
    () => board.reduce((sum, s) => sum + (Number(s.focus_minutes_today) || 0), 0),
    [board]
  )

  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-lg font-bold text-slate-900 flex items-center gap-2">
            <Flame className="w-5 h-5 text-orange-500" /> Streak Panel
          </h3>
          <p className="text-xs text-slate-500 inline-flex items-center gap-1.5 mt-0.5">
            <Eye className="w-3.5 h-3.5 text-indigo-600" />
            View-Only Group Status · Group Focus ({selectedDate}):{' '}
            <strong className="text-slate-900">{Math.round(totalGroupFocus)} min</strong>
          </p>
        </div>

        <div className="flex items-center gap-2">
          <input
            type="date"
            value={selectedDate}
            onChange={(e) => setSelectedDate(e.target.value)}
            className="rounded-xl border border-slate-300 px-2.5 py-1.5 text-xs font-medium bg-white"
          />
          <button
            type="button"
            onClick={() => loadBoard(selectedDate)}
            disabled={boardLoading}
            className="p-1.5 rounded-xl border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 disabled:opacity-50"
            title="Refresh streak panel"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${boardLoading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {boardError && (
        <div className="card p-4 bg-rose-50 border-rose-200 text-xs text-rose-700 font-medium">
          {boardError}
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {board.map((s) => {
          const isMe = s.user_id === userId
          const sylPct = Math.round(((s.syllabus_completed || 0) / Math.max(s.syllabus_total || 1, 1)) * 100)
          const lectures = Array.isArray(s.lectures) ? s.lectures : []

          return (
            <div
              key={s.user_id}
              className={`card p-4 space-y-4 ${isMe ? 'border-indigo-300 ring-1 ring-indigo-100' : ''}`}
            >
              {/* Student Header */}
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div
                    className="w-9 h-9 rounded-full overflow-hidden text-white font-bold text-sm flex items-center justify-center shrink-0 ring-1 ring-slate-200"
                    style={{ backgroundColor: s.avatar_color || '#4f46e5' }}
                  >
                    {s.avatar_url ? (
                      <img src={s.avatar_url} alt={s.display_name} className="w-full h-full object-cover" />
                    ) : (
                      (s.display_name || 'S').charAt(0).toUpperCase()
                    )}
                  </div>
                  <div className="min-w-0">
                    <div className="font-bold text-sm text-slate-900 truncate">
                      {s.display_name}{' '}
                      {isMe && <span className="text-[10px] font-semibold text-indigo-600">(You)</span>}
                    </div>
                    <div className="text-[11px] text-slate-500 flex items-center gap-1">
                      <Clock className="w-3 h-3" /> {Math.round(Number(s.focus_minutes_today) || 0)} min focus
                    </div>
                  </div>
                </div>

                <div className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-amber-50 border border-amber-200 text-amber-800 text-xs font-bold shrink-0">
                  <Flame className="w-3.5 h-3.5 text-amber-500" /> {s.streak || 0}d
                </div>
              </div>

              {/* Syllabus Progress */}
              <div className="space-y-1">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-medium text-slate-600 inline-flex items-center gap-1">
                    <BookOpen className="w-3.5 h-3.5 text-indigo-500" /> Syllabus
                  </span>
                  <span className="font-bold text-slate-900">
                    {s.syllabus_completed || 0}/{s.syllabus_total || 101} ({sylPct}%)
                  </span>
                </div>
                <div className="h-2 rounded-full bg-slate-100 overflow-hidden">
                  <div className="h-full rounded-full bg-indigo-600 transition-all" style={{ width: `${sylPct}%` }} />
                </div>
              </div>

              {/* Today's Mock Log */}
              <div className="rounded-xl bg-slate-50 border border-slate-100 p-3 space-y-1">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-slate-700 inline-flex items-center gap-1">
                    <FileBarChart2 className="w-3.5 h-3.5 text-emerald-600" /> Mock Log
                  </span>
                  {s.today_mock ? (
                    <span className="font-bold text-emerald-700">Total: {s.today_mock.total_marks}</span>
                  ) : (
                    <span className="text-[11px] text-slate-400">No mock on this date</span>
                  )}
                </div>
                {s.today_mock ? (
                  <>
                    <div className="text-xs font-medium text-slate-900 truncate">{s.today_mock.label}</div>
                    <div className="text-[11px] text-slate-500">
                      M {s.today_mock.maths_marks} · R {s.today_mock.reasoning_marks} · E {s.today_mock.english_marks} · GK {s.today_mock.gk_marks}
                    </div>
                  </>
                ) : s.latest_mock ? (
                  <div className="text-[11px] text-slate-500 truncate">
                    Latest: {s.latest_mock.label} ({s.latest_mock.total_marks}) · {s.latest_mock.mock_date}
                  </div>
                ) : null}
              </div>

              {/* Planned Lectures (View-Only) */}
              <div className="space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-slate-700 inline-flex items-center gap-1">
                    <PlaySquare className="w-3.5 h-3.5 text-rose-500" /> Lectures ({selectedDate})
                  </span>
                  <span className="font-bold text-slate-900">
                    {s.lectures_watched || 0}/{s.lectures_total || 0} done
                  </span>
                </div>

                {lectures.length === 0 ? (
                  <div className="text-xs text-slate-400 bg-slate-50 rounded-lg p-2.5 text-center">
                    No videos added for this date.
                  </div>
                ) : (
                  <ul className="space-y-1.5 max-h-40 overflow-y-auto pr-1">
                    {lectures.map((lec, idx) => (
                      <li
                        key={idx}
                        className={`flex items-start gap-2 text-xs rounded-lg p-2 border ${
                          lec.is_watched
                            ? 'bg-emerald-50/60 border-emerald-100 text-slate-600'
                            : 'bg-white border-slate-100 text-slate-800'
                        }`}
                      >
                        {lec.is_watched ? (
                          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0 mt-0.5" />
                        ) : (
                          <Circle className="w-3.5 h-3.5 text-slate-300 shrink-0 mt-0.5" />
                        )}
                        <div className="min-w-0">
                          <div className={`font-medium leading-snug line-clamp-2 ${lec.is_watched ? 'line-through opacity-75' : ''}`}>
                            {lec.title}
                          </div>
                          <div className="text-[10px] text-slate-400 truncate">
                            {lec.channel_name} · {lec.video_type}
                          </div>
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
          )
        })}
        {!boardLoading && board.length === 0 && !boardError && (
          <div className="col-span-full card p-8 text-center text-sm text-slate-500">
            No student profiles found yet.
          </div>
        )}
      </div>
    </section>
  )
}
