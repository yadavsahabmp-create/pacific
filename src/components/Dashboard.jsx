import React from 'react'
import { Flame, BookOpen, Flag, FileCheck2, PlaySquare, ArrowRight } from 'lucide-react'
import { getTodayISO } from '../lib/supabase'

export default function Dashboard({
  userEmail,
  syllabus,
  mocks,
  redFlagsCount,
  streak,
  lectures,
  onNavigate,
}) {
  const today = getTodayISO()
  const totalChapters = syllabus.length
  const completedChapters = syllabus.filter((s) => s.is_completed).length
  const syllabusPct = totalChapters ? Math.round((completedChapters / totalChapters) * 100) : 0
  const todayLectures = lectures.filter((l) => l.lecture_date === today)
  const latestMock = mocks[0]

  const cards = [
    {
      label: 'Consistency Streak',
      value: `${streak} day${streak === 1 ? '' : 's'}`,
      sub: 'Updated by Focus Lock',
      icon: Flame,
      color: 'text-orange-600 bg-orange-50',
      tab: 'focus',
    },
    {
      label: 'Syllabus Progress',
      value: `${completedChapters} / ${totalChapters}`,
      sub: `${syllabusPct}% complete`,
      icon: BookOpen,
      color: 'text-indigo-600 bg-indigo-50',
      tab: 'syllabus',
    },
    {
      label: 'Pending Red Flags',
      value: `${redFlagsCount}`,
      sub: 'Unrevised wrong questions',
      icon: Flag,
      color: 'text-rose-600 bg-rose-50',
      tab: 'redflag',
    },
    {
      label: 'Today’s Lectures',
      value: `${todayLectures.length}`,
      sub: 'Distraction-free queue',
      icon: PlaySquare,
      color: 'text-emerald-600 bg-emerald-50',
      tab: 'lectures',
    },
  ]

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2">
        <div>
          <h2 className="text-2xl font-bold text-slate-900">Home Dashboard</h2>
          <p className="text-sm text-slate-500">
            Signed in as <span className="font-medium text-slate-700">{userEmail}</span> · {today}
          </p>
        </div>
        <button
          onClick={() => onNavigate('focus')}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold transition"
        >
          Start Focus Session <ArrowRight className="w-4 h-4" />
        </button>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {cards.map((c) => {
          const Icon = c.icon
          return (
            <button
              key={c.label}
              onClick={() => onNavigate(c.tab)}
              className="card p-5 text-left hover:border-indigo-300 transition space-y-3"
            >
              <div className={`w-10 h-10 rounded-xl flex items-center justify-center ${c.color}`}>
                <Icon className="w-5 h-5" />
              </div>
              <div>
                <div className="text-xs font-medium text-slate-500">{c.label}</div>
                <div className="text-2xl font-bold text-slate-900 mt-0.5">{c.value}</div>
                <div className="text-xs text-slate-500 mt-1">{c.sub}</div>
              </div>
            </button>
          )
        })}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="card p-5 space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 font-semibold text-slate-900">
              <FileCheck2 className="w-4 h-4 text-indigo-600" />
              Latest Mock Result
            </div>
            <button onClick={() => onNavigate('mocks')} className="text-xs font-medium text-indigo-600 hover:underline">
              Open Mock Log
            </button>
          </div>
          {latestMock ? (
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="font-medium text-slate-800">{latestMock.label}</span>
                <span className="text-xs text-slate-500">{latestMock.mock_date}</span>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 text-xs">
                <div className="bg-slate-50 rounded-lg p-2">Maths: <b>{latestMock.maths_marks}</b></div>
                <div className="bg-slate-50 rounded-lg p-2">Reas: <b>{latestMock.reasoning_marks}</b></div>
                <div className="bg-slate-50 rounded-lg p-2">Eng: <b>{latestMock.english_marks}</b></div>
                <div className="bg-slate-50 rounded-lg p-2">GK: <b>{latestMock.gk_marks}</b></div>
                <div className="bg-indigo-50 text-indigo-700 rounded-lg p-2">Total: <b>{latestMock.total_marks}</b></div>
              </div>
            </div>
          ) : (
            <p className="text-sm text-slate-500">No mocks logged yet. Add your first mock to auto-create its Red Flag box.</p>
          )}
        </div>

        <div className="card p-5 space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 font-semibold text-slate-900">
              <PlaySquare className="w-4 h-4 text-emerald-600" />
              Today’s Planned Classes
            </div>
            <button onClick={() => onNavigate('lectures')} className="text-xs font-medium text-indigo-600 hover:underline">
              Open YouTube Planner
            </button>
          </div>
          {todayLectures.length > 0 ? (
            <ul className="space-y-2">
              {todayLectures.slice(0, 4).map((l) => (
                <li key={l.id} className="flex items-center justify-between text-sm bg-slate-50 rounded-lg px-3 py-2">
                  <span className="truncate font-medium text-slate-800">{l.title}</span>
                  <span className="text-xs text-slate-500 ml-2 shrink-0 capitalize">{l.video_type}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-slate-500">No classes added for today yet. Use Add Class to queue only what you need.</p>
          )}
        </div>
      </div>
    </div>
  )
}
