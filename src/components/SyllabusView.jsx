import React, { useMemo, useState } from 'react'
import { CheckCircle2, Circle, BookMarked } from 'lucide-react'
import { supabase } from '../lib/supabase'

const SUBJECT_ORDER = ['Maths', 'Reasoning', 'English', 'GK & GS']

export default function SyllabusView({ syllabus, onRefresh }) {
  const [activeSubject, setActiveSubject] = useState('Maths')
  const [filter, setFilter] = useState('all') // all | completed | incomplete
  const [savingId, setSavingId] = useState(null)

  const filtered = useMemo(() => {
    return syllabus
      .filter((item) => item.subject === activeSubject)
      .filter((item) => {
        if (filter === 'completed') return item.is_completed
        if (filter === 'incomplete') return !item.is_completed
        return true
      })
      .sort((a, b) => a.serial_no - b.serial_no)
  }, [syllabus, activeSubject, filter])

  const countsBySubject = useMemo(() => {
    const map = {}
    for (const s of SUBJECT_ORDER) {
      const list = syllabus.filter((i) => i.subject === s)
      map[s] = { done: list.filter((i) => i.is_completed).length, total: list.length }
    }
    return map
  }, [syllabus])

  async function toggleCompleted(item) {
    setSavingId(item.id)
    const { error } = await supabase
      .from('syllabus_progress')
      .update({ is_completed: !item.is_completed, updated_at: new Date().toISOString() })
      .eq('id', item.id)
    if (!error) await onRefresh()
    setSavingId(null)
  }

  async function updateSource(item, field, value) {
    const { error } = await supabase
      .from('syllabus_progress')
      .update({ [field]: value, updated_at: new Date().toISOString() })
      .eq('id', item.id)
    if (!error) await onRefresh()
  }

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-2xl font-bold text-slate-900">Syllabus Tracker</h2>
        <p className="text-sm text-slate-500">
          4 subjects · max 2 sources per chapter · live completion tracking (Reasoning renumbered 1–39)
        </p>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {SUBJECT_ORDER.map((sub) => {
          const c = countsBySubject[sub] || { done: 0, total: 0 }
          const pct = c.total ? Math.round((c.done / c.total) * 100) : 0
          const active = activeSubject === sub
          return (
            <button
              key={sub}
              onClick={() => setActiveSubject(sub)}
              className={`card p-4 text-left transition ${active ? 'border-indigo-500 ring-2 ring-indigo-100' : 'hover:border-slate-300'}`}
            >
              <div className="flex items-center justify-between">
                <span className="font-semibold text-sm text-slate-900">{sub}</span>
                <span className="text-xs font-semibold text-indigo-600">{pct}%</span>
              </div>
              <div className="text-xs text-slate-500 mt-1">
                {c.done} / {c.total} completed
              </div>
              <div className="w-full h-1.5 bg-slate-100 rounded-full mt-2 overflow-hidden">
                <div className="h-full bg-indigo-600 rounded-full transition-all" style={{ width: `${pct}%` }} />
              </div>
            </button>
          )
        })}
      </div>

      <div className="flex items-center gap-2 text-xs font-medium">
        {['all', 'incomplete', 'completed'].map((f) => (
          <button
            key={f}
            onClick={() => setFilter(f)}
            className={`px-3 py-1.5 rounded-full border capitalize transition ${
              filter === f
                ? 'bg-slate-900 text-white border-slate-900'
                : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
            }`}
          >
            {f}
          </button>
        ))}
      </div>

      <div className="card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 border-b border-slate-200 text-xs text-slate-500 uppercase tracking-wide">
              <tr>
                <th className="px-4 py-3 text-left w-14">No.</th>
                <th className="px-4 py-3 text-left">Chapter / Topic</th>
                <th className="px-4 py-3 text-left hidden md:table-cell">Section</th>
                <th className="px-4 py-3 text-left">Source 1</th>
                <th className="px-4 py-3 text-left">Source 2</th>
                <th className="px-4 py-3 text-center w-28">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.map((item) => (
                <tr key={item.id} className={item.is_completed ? 'bg-emerald-50/40' : 'bg-white'}>
                  <td className="px-4 py-3 font-mono text-xs text-slate-500">{item.serial_no}</td>
                  <td className="px-4 py-3 font-medium text-slate-800">{item.chapter_name}</td>
                  <td className="px-4 py-3 text-xs text-slate-500 hidden md:table-cell">{item.section}</td>
                  <td className="px-4 py-2.5">
                    <input
                      type="text"
                      defaultValue={item.source_1 || ''}
                      onBlur={(e) => {
                        if (e.target.value !== (item.source_1 || '')) updateSource(item, 'source_1', e.target.value)
                      }}
                      placeholder="Primary book/teacher"
                      className="w-full min-w-[140px] text-xs rounded-lg border border-slate-200 px-2.5 py-1.5 bg-white focus:outline-none focus:ring-2 focus:ring-indigo-400"
                    />
                  </td>
                  <td className="px-4 py-2.5">
                    <input
                      type="text"
                      defaultValue={item.source_2 || ''}
                      onBlur={(e) => {
                        if (e.target.value !== (item.source_2 || '')) updateSource(item, 'source_2', e.target.value)
                      }}
                      placeholder="Practice source"
                      className="w-full min-w-[140px] text-xs rounded-lg border border-slate-200 px-2.5 py-1.5 bg-white focus:outline-none focus:ring-2 focus:ring-indigo-400"
                    />
                  </td>
                  <td className="px-4 py-3 text-center">
                    <button
                      disabled={savingId === item.id}
                      onClick={() => toggleCompleted(item)}
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold transition ${
                        item.is_completed
                          ? 'bg-emerald-100 text-emerald-700 hover:bg-emerald-200'
                          : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                      }`}
                    >
                      {item.is_completed ? <CheckCircle2 className="w-3.5 h-3.5" /> : <Circle className="w-3.5 h-3.5" />}
                      {item.is_completed ? 'Done' : 'Pending'}
                    </button>
                  </td>
                </tr>
              ))}
              {filtered.length === 0 && (
                <tr>
                  <td colSpan={6} className="px-4 py-8 text-center text-sm text-slate-500">
                    <BookMarked className="w-5 h-5 mx-auto mb-1 text-slate-400" />
                    No chapters match this filter.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  )
}
