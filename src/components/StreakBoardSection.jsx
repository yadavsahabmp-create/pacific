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
  Trophy,
  Crown,
} from 'lucide-react'
import { supabase, getTodayISO } from '../lib/supabase'

function formatTimeSec(sec) {
  const s = Math.max(0, Math.round(Number(sec) || 0))
  const m = Math.floor(s / 60)
  const r = s % 60
  return `${m}m ${String(r).padStart(2, '0')}s`
}

export default function StreakBoardSection({ userId }) {
  const [selectedDate, setSelectedDate] = useState(getTodayISO())
  const [tab, setTab] = useState('streaks')
  const [board, setBoard] = useState([])
  const [leaderboard, setLeaderboard] = useState([])
  const [boardLoading, setBoardLoading] = useState(false)
  const [boardError, setBoardError] = useState('')

  async function loadBoard(dateISO) {
    setBoardLoading(true)
    setBoardError('')
    try {
      const [boardRes, lbRes] = await Promise.all([
        supabase.rpc('get_group_daily_board', { p_date: dateISO }),
        supabase.rpc('get_daily_drill_leaderboard', { p_date: dateISO }),
      ])
      if (boardRes.error) throw boardRes.error
      setBoard(Array.isArray(boardRes.data) ? boardRes.data : [])
      setLeaderboard(Array.isArray(lbRes.data) ? lbRes.data : [])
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

  const topScorer = leaderboard.length > 0 ? leaderboard[0] : null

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

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-xl border border-slate-200 bg-slate-50 p-0.5">
            <button
              type="button"
              onClick={() => setTab('streaks')}
              className={`px-2.5 py-1 rounded-lg text-xs font-semibold transition ${
                tab === 'streaks' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500 hover:text-slate-700'
              }`}
            >
              Streaks
            </button>
            <button
              type="button"
              onClick={() => setTab('leaderboard')}
              className={`px-2.5 py-1 rounded-lg text-xs font-semibold inline-flex items-center gap-1 transition ${
                tab === 'leaderboard' ? 'bg-white text-amber-700 shadow-sm' : 'text-slate-500 hover:text-slate-700'
              }`}
            >
              <Trophy className="w-3.5 h-3.5" /> Top Scorer
              {leaderboard.length > 0 && (
                <span className="ml-0.5 px-1.5 py-0.2 rounded-full bg-amber-100 text-amber-800 text-[10px] font-bold">
                  {leaderboard.length}
                </span>
              )}
            </button>
          </div>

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

      {/* Testbook-style Top Scorer highlight strip */}
      {topScorer && tab === 'streaks' && (
        <button
          type="button"
          onClick={() => setTab('leaderboard')}
          className="w-full text-left card px-4 py-2.5 bg-amber-50/70 border-amber-200 hover:bg-amber-50 transition flex flex-wrap items-center justify-between gap-2"
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <Crown className="w-4 h-4 text-amber-500 shrink-0" />
            <span className="text-xs font-bold text-amber-900">
              Top Scorer ({selectedDate}): {topScorer.display_name}
            </span>
          </div>
          <div className="flex items-center gap-3 text-xs font-semibold text-amber-800">
            <span>
              {Number(topScorer.score).toFixed(1)}/{Number(topScorer.max_marks || 50)}
            </span>
            <span>{Number(topScorer.accuracy).toFixed(0)}% acc</span>
            <span className="inline-flex items-center gap-1">
              <Clock className="w-3 h-3" /> {formatTimeSec(topScorer.time_taken_sec)}
            </span>
          </div>
        </button>
      )}

      {boardError && (
        <div className="card p-4 bg-rose-50 border-rose-200 text-xs text-rose-700 font-medium">
          {boardError}
        </div>
      )}

      {tab === 'leaderboard' ? (
        <div className="card p-4 space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 text-sm font-bold text-slate-900">
              <Trophy className="w-4 h-4 text-amber-500" /> Daily Drill Leaderboard ({selectedDate})
            </div>
            <span className="text-[11px] text-slate-500">Ranked by Score → Fastest Time</span>
          </div>

          {leaderboard.length === 0 ? (
            <div className="rounded-xl bg-slate-50 border border-slate-100 p-6 text-center text-xs text-slate-500">
              Koi score submit nahi hua hai {selectedDate} ke liye. Daily Drill complete karke submit karo!
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {leaderboard.map((row, idx) => {
                const isMe = row.user_id === userId
                const rank = idx + 1
                const rankBadge =
                  rank === 1
                    ? 'bg-amber-100 text-amber-800 border-amber-200'
                    : rank === 2
                    ? 'bg-slate-200 text-slate-800 border-slate-300'
                    : rank === 3
                    ? 'bg-orange-100 text-orange-800 border-orange-200'
                    : 'bg-slate-50 text-slate-600 border-slate-200'
                return (
                  <div
                    key={row.user_id}
                    className={`py-2.5 px-2 flex flex-wrap items-center justify-between gap-3 rounded-lg ${
                      isMe ? 'bg-indigo-50/50' : ''
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span className={`w-7 h-7 rounded-full border text-xs font-bold flex items-center justify-center shrink-0 ${rankBadge}`}>
                        {rank === 1 ? <Crown className="w-3.5 h-3.5" /> : `#${rank}`}
                      </span>
                      <div
                        className="w-8 h-8 rounded-full overflow-hidden text-white font-bold text-xs flex items-center justify-center shrink-0 ring-1 ring-slate-200"
                        style={{ backgroundColor: row.avatar_color || '#4f46e5' }}
                      >
                        {row.avatar_url ? (
                          <img src={row.avatar_url} alt={row.display_name} className="w-full h-full object-cover" />
                        ) : (
                          (row.display_name || 'S').charAt(0).toUpperCase()
                        )}
                      </div>
                      <div className="min-w-0">
                        <div className="text-sm font-bold text-slate-900 truncate">
                          {row.display_name}{' '}
                          {isMe && <span className="text-[10px] font-semibold text-indigo-600">(You)</span>}
                        </div>
                        <div className="text-[11px] text-slate-500">
                          {row.correct_count} correct · {row.wrong_count} wrong · {row.attempted} attempted
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-3 text-right shrink-0">
                      <div>
                        <div className="text-sm font-extrabold text-slate-900">
                          {Number(row.score).toFixed(2)}
                          <span className="text-[11px] font-medium text-slate-400">/{Number(row.max_marks || 50)}</span>
                        </div>
                        <div className="text-[11px] text-slate-500">
                          {Number(row.accuracy).toFixed(0)}% acc · {formatTimeSec(row.time_taken_sec)}
                        </div>
                      </div>
                    </div>
                  </div>
                )
              })}
            </div>
          )}
        </div>
      ) : (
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
      )}
    </section>
  )
}
