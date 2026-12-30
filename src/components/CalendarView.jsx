import React, { useMemo, useState } from 'react'
import { CalendarDays } from 'lucide-react'
import { getTodayISO } from '../lib/supabase'

// Automatic calendar from today through 31 Dec 2027
function buildMonthsThrough2027() {
  const start = new Date()
  const months = []
  let y = start.getFullYear()
  let m = start.getMonth()
  while (y < 2027 || (y === 2027 && m <= 11)) {
    const first = new Date(y, m, 1)
    const daysInMonth = new Date(y, m + 1, 0).getDate()
    const leadingBlanks = first.getDay() // 0=Sun
    const label = first.toLocaleDateString('en-IN', { month: 'long', year: 'numeric' })
    const days = []
    for (let d = 1; d <= daysInMonth; d++) {
      const iso = `${y}-${String(m + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`
      const dayName = new Date(y, m, d).toLocaleDateString('en-IN', { weekday: 'short' })
      days.push({ iso, day: d, dayName })
    }
    months.push({ key: `${y}-${m}`, label, leadingBlanks, days })
    m += 1
    if (m > 11) {
      m = 0
      y += 1
    }
  }
  return months
}

export default function CalendarView({ mocks, focusSessions, lectures }) {
  const today = getTodayISO()
  const months = useMemo(() => buildMonthsThrough2027(), [])
  const [selectedDate, setSelectedDate] = useState(today)

  const mockDates = useMemo(() => new Set(mocks.map((x) => x.mock_date)), [mocks])
  const focusDates = useMemo(() => new Set(focusSessions.map((x) => x.session_date)), [focusSessions])
  const lectureDates = useMemo(() => new Set(lectures.map((x) => x.lecture_date)), [lectures])

  const dayMocks = mocks.filter((x) => x.mock_date === selectedDate)
  const dayFocus = focusSessions.filter((x) => x.session_date === selectedDate)
  const dayLectures = lectures.filter((x) => x.lecture_date === selectedDate)

  const endDate = new Date('2027-12-31T00:00:00')
  const daysLeft = Math.max(0, Math.ceil((endDate - new Date(`${today}T00:00:00`)) / 86400000))

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2">
        <div>
          <h2 className="text-2xl font-bold text-slate-900">Automatic Calendar</h2>
          <p className="text-sm text-slate-500">
            Covering today ({today}) through 31 Dec 2027 · <b>{daysLeft} days</b> remaining
          </p>
        </div>
        <div className="flex items-center gap-3 text-xs text-slate-600">
          <span className="inline-flex items-center gap-1"><span className="w-2.5 h-2.5 rounded-full bg-indigo-500" /> Mock</span>
          <span className="inline-flex items-center gap-1"><span className="w-2.5 h-2.5 rounded-full bg-orange-500" /> Focus</span>
          <span className="inline-flex items-center gap-1"><span className="w-2.5 h-2.5 rounded-full bg-emerald-500" /> Lectures</span>
        </div>
      </div>

      <div className="card p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-indigo-50/50 border-indigo-200">
        <div className="flex items-center gap-2 text-indigo-900 font-semibold text-sm">
          <CalendarDays className="w-4 h-4" />
          Selected: {selectedDate}
        </div>
        <div className="flex flex-wrap gap-3 text-xs text-slate-700">
          <span>Mocks: <b>{dayMocks.length}</b></span>
          <span>Focus sessions: <b>{dayFocus.length}</b></span>
          <span>Lectures: <b>{dayLectures.length}</b></span>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
        {months.map((mo) => (
          <div key={mo.key} className="card p-4 space-y-3">
            <h3 className="font-semibold text-slate-900 text-sm">{mo.label}</h3>
            <div className="grid grid-cols-7 gap-1 text-[10px] font-semibold text-slate-400 text-center">
              {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((d) => (
                <div key={d}>{d}</div>
              ))}
            </div>
            <div className="grid grid-cols-7 gap-1">
              {Array.from({ length: mo.leadingBlanks }).map((_, i) => (
                <div key={`b-${i}`} />
              ))}
              {mo.days.map((d) => {
                const isToday = d.iso === today
                const isSelected = d.iso === selectedDate
                const isPast = d.iso < today
                return (
                  <button
                    key={d.iso}
                    onClick={() => setSelectedDate(d.iso)}
                    title={`${d.dayName}, ${d.iso}`}
                    className={`relative h-9 rounded-lg text-xs font-medium flex flex-col items-center justify-center transition ${
                      isSelected
                        ? 'bg-indigo-600 text-white shadow'
                        : isToday
                        ? 'bg-indigo-100 text-indigo-800 ring-1 ring-indigo-500'
                        : isPast
                        ? 'text-slate-300 hover:bg-slate-100'
                        : 'text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    <span>{d.day}</span>
                    <span className="flex gap-0.5 mt-0.5">
                      {mockDates.has(d.iso) && <span className={`w-1 h-1 rounded-full ${isSelected ? 'bg-white' : 'bg-indigo-500'}`} />}
                      {focusDates.has(d.iso) && <span className={`w-1 h-1 rounded-full ${isSelected ? 'bg-amber-200' : 'bg-orange-500'}`} />}
                      {lectureDates.has(d.iso) && <span className={`w-1 h-1 rounded-full ${isSelected ? 'bg-emerald-200' : 'bg-emerald-500'}`} />}
                    </span>
                  </button>
                )
              })}
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}
