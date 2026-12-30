import React, { useState } from 'react'
import { Plus, Trash2, Flag } from 'lucide-react'
import { supabase, getTodayISO } from '../lib/supabase'

export default function MockLogView({ mocks, onRefresh, onOpenRedFlags }) {
  const [label, setLabel] = useState('')
  const [dateMode, setDateMode] = useState('auto') // auto | manual
  const [manualDate, setManualDate] = useState(getTodayISO())
  const [maths, setMaths] = useState('')
  const [reasoning, setReasoning] = useState('')
  const [english, setEnglish] = useState('')
  const [gk, setGk] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [msg, setMsg] = useState('')

  const totalPreview =
    (Number(maths) || 0) + (Number(reasoning) || 0) + (Number(english) || 0) + (Number(gk) || 0)

  async function handleAddMock(e) {
    e.preventDefault()
    if (!label.trim()) return
    setSubmitting(true)
    setMsg('')
    const mockDate = dateMode === 'auto' ? getTodayISO() : manualDate

    const { error } = await supabase.from('mock_logs').insert({
      label: label.trim(),
      mock_date: mockDate,
      maths_marks: Number(maths) || 0,
      reasoning_marks: Number(reasoning) || 0,
      english_marks: Number(english) || 0,
      gk_marks: Number(gk) || 0,
    })

    if (!error) {
      setLabel('')
      setMaths('')
      setReasoning('')
      setEnglish('')
      setGk('')
      setMsg('Mock saved & matching Red Flag box automatically created!')
      await onRefresh()
    } else {
      setMsg(`Error: ${error.message}`)
    }
    setSubmitting(false)
  }

  async function handleDelete(id) {
    if (!confirm('Delete this mock log and its linked Red Flag box?')) return
    await supabase.from('mock_logs').delete().eq('id', id)
    await onRefresh()
  }

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-bold text-slate-900">Mock Log</h2>
        <p className="text-sm text-slate-500">
          Every mock entry automatically creates a matching Red Flag box with the same label and date.
        </p>
      </div>

      <form onSubmit={handleAddMock} className="card p-5 space-y-4">
        <h3 className="font-semibold text-slate-900 text-sm">Add Daily Mock Result</h3>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">Mock Label</label>
            <input
              required
              value={label}
              onChange={(e) => setLabel(e.target.value)}
              placeholder="e.g., SSC CGL Full Mock #12 (Testbook)"
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">Date</label>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setDateMode('auto')}
                className={`px-3 py-2 rounded-xl text-xs font-semibold border transition ${
                  dateMode === 'auto' ? 'bg-indigo-600 text-white border-indigo-600' : 'bg-white text-slate-600 border-slate-300'
                }`}
              >
                Auto ({getTodayISO()})
              </button>
              <button
                type="button"
                onClick={() => setDateMode('manual')}
                className={`px-3 py-2 rounded-xl text-xs font-semibold border transition ${
                  dateMode === 'manual' ? 'bg-indigo-600 text-white border-indigo-600' : 'bg-white text-slate-600 border-slate-300'
                }`}
              >
                Manual
              </button>
              {dateMode === 'manual' && (
                <input
                  type="date"
                  value={manualDate}
                  onChange={(e) => setManualDate(e.target.value)}
                  className="rounded-xl border border-slate-300 px-2.5 py-1.5 text-sm"
                />
              )}
            </div>
          </div>
        </div>

        <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">Maths</label>
            <input type="number" step="0.5" value={maths} onChange={(e) => setMaths(e.target.value)} placeholder="0" className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">Reasoning</label>
            <input type="number" step="0.5" value={reasoning} onChange={(e) => setReasoning(e.target.value)} placeholder="0" className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">English</label>
            <input type="number" step="0.5" value={english} onChange={(e) => setEnglish(e.target.value)} placeholder="0" className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">GK &amp; GS</label>
            <input type="number" step="0.5" value={gk} onChange={(e) => setGk(e.target.value)} placeholder="0" className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />
          </div>
          <div>
            <label className="block text-xs font-medium text-indigo-700 mb-1">Total (Auto)</label>
            <div className="rounded-xl bg-indigo-50 border border-indigo-200 px-3 py-2 text-sm font-bold text-indigo-700">
              {totalPreview.toFixed(2).replace(/\.00$/, '')}
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3">
          {msg ? <span className="text-xs font-medium text-emerald-700">{msg}</span> : <span />}
          <button
            type="submit"
            disabled={submitting}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold transition disabled:opacity-50"
          >
            <Plus className="w-4 h-4" /> Save Mock &amp; Create Red Flag Box
          </button>
        </div>
      </form>

      <div className="card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 border-b border-slate-200 text-xs text-slate-500 uppercase tracking-wide">
              <tr>
                <th className="px-4 py-3 text-left">Date</th>
                <th className="px-4 py-3 text-left">Mock Label</th>
                <th className="px-4 py-3 text-right">Maths</th>
                <th className="px-4 py-3 text-right">Reasoning</th>
                <th className="px-4 py-3 text-right">English</th>
                <th className="px-4 py-3 text-right">GK/GS</th>
                <th className="px-4 py-3 text-right">Total</th>
                <th className="px-4 py-3 text-center">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {mocks.map((m) => (
                <tr key={m.id} className="hover:bg-slate-50/70">
                  <td className="px-4 py-3 text-xs text-slate-500 whitespace-nowrap">{m.mock_date}</td>
                  <td className="px-4 py-3 font-medium text-slate-900">{m.label}</td>
                  <td className="px-4 py-3 text-right">{m.maths_marks}</td>
                  <td className="px-4 py-3 text-right">{m.reasoning_marks}</td>
                  <td className="px-4 py-3 text-right">{m.english_marks}</td>
                  <td className="px-4 py-3 text-right">{m.gk_marks}</td>
                  <td className="px-4 py-3 text-right font-bold text-indigo-700">{m.total_marks}</td>
                  <td className="px-4 py-3 text-center whitespace-nowrap">
                    <button
                      onClick={onOpenRedFlags}
                      title="Open Red Flag box"
                      className="inline-flex items-center gap-1 text-xs font-medium text-rose-600 hover:underline mr-3"
                    >
                      <Flag className="w-3.5 h-3.5" /> Red Flag
                    </button>
                    <button
                      onClick={() => handleDelete(m.id)}
                      className="text-slate-400 hover:text-rose-600"
                      title="Delete mock"
                    >
                      <Trash2 className="w-4 h-4 inline" />
                    </button>
                  </td>
                </tr>
              ))}
              {mocks.length === 0 && (
                <tr>
                  <td colSpan={8} className="px-4 py-8 text-center text-sm text-slate-500">
                    No mock tests logged yet.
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
