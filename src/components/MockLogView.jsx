import React, { useMemo, useState } from 'react'
import { Plus, Trash2, Flag, TrendingUp, TrendingDown, Award, BarChart3 } from 'lucide-react'
import { supabase, getTodayISO } from '../lib/supabase'

const SERIES_META = [
  { key: 'total_marks', label: 'Total', color: '#4f46e5' },
  { key: 'maths_marks', label: 'Maths', color: '#059669' },
  { key: 'reasoning_marks', label: 'Reasoning', color: '#d97706' },
  { key: 'english_marks', label: 'English', color: '#0284c7' },
  { key: 'gk_marks', label: 'GK & GS', color: '#e11d48' },
]

function ScoreTrendChart({ mocks }) {
  const [activeKey, setActiveKey] = useState('total_marks')
  const [hoveredIdx, setHoveredIdx] = useState(null)

  const ordered = useMemo(() => {
    return [...mocks].sort((a, b) => {
      const d = String(a.mock_date).localeCompare(String(b.mock_date))
      if (d !== 0) return d
      return String(a.created_at || '').localeCompare(String(b.created_at || ''))
    })
  }, [mocks])

  const series = SERIES_META.find((s) => s.key === activeKey) || SERIES_META[0]
  const values = ordered.map((m) => Number(m[activeKey]) || 0)

  const latest = values[values.length - 1] ?? 0
  const prev = values.length > 1 ? values[values.length - 2] : null
  const delta = prev !== null ? latest - prev : null
  const best = values.length ? Math.max(...values) : 0
  const avg = values.length ? values.reduce((a, b) => a + b, 0) / values.length : 0

  const W = 680
  const H = 210
  const PAD = { top: 20, right: 24, bottom: 34, left: 42 }
  const plotW = W - PAD.left - PAD.right
  const plotH = H - PAD.top - PAD.bottom

  const rawMin = Math.min(...values, 0)
  const rawMax = Math.max(...values, 10)
  const yMin = Math.max(0, Math.floor(rawMin * 0.9))
  const yMax = Math.ceil(rawMax * 1.08) || 10
  const ySpan = Math.max(yMax - yMin, 1)

  const points = ordered.map((m, idx) => {
    const x =
      ordered.length === 1
        ? PAD.left + plotW / 2
        : PAD.left + (idx / (ordered.length - 1)) * plotW
    const y = PAD.top + plotH - (((Number(m[activeKey]) || 0) - yMin) / ySpan) * plotH
    return { x, y, mock: m, val: Number(m[activeKey]) || 0 }
  })

  const linePath = points.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(' ')
  const areaPath =
    points.length > 1
      ? `${linePath} L ${points[points.length - 1].x.toFixed(1)} ${(PAD.top + plotH).toFixed(1)} L ${points[0].x.toFixed(1)} ${(PAD.top + plotH).toFixed(1)} Z`
      : ''

  const yTicks = [0, 0.25, 0.5, 0.75, 1].map((t) => Math.round(yMin + ySpan * t))
  const activePoint = hoveredIdx !== null ? points[hoveredIdx] : null

  return (
    <div className="card p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <BarChart3 className="w-4 h-4 text-indigo-600" />
          <h3 className="font-semibold text-slate-900 text-sm">Score Trend</h3>
          <span className="text-xs text-slate-400">({ordered.length} mock{ordered.length === 1 ? '' : 's'})</span>
        </div>

        <div className="flex items-center gap-1.5 flex-wrap">
          {SERIES_META.map((s) => (
            <button
              key={s.key}
              type="button"
              onClick={() => {
                setActiveKey(s.key)
                setHoveredIdx(null)
              }}
              className={`px-2.5 py-1 rounded-full text-xs font-semibold border transition ${
                activeKey === s.key
                  ? 'text-white border-transparent'
                  : 'bg-white text-slate-600 border-slate-200 hover:border-slate-300'
              }`}
              style={activeKey === s.key ? { backgroundColor: s.color } : undefined}
            >
              {s.label}
            </button>
          ))}
        </div>
      </div>

      {/* KPI Summary Row */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="rounded-xl bg-slate-50 border border-slate-100 p-3">
          <div className="text-[11px] font-medium text-slate-500">Latest ({series.label})</div>
          <div className="text-lg font-bold text-slate-900 mt-0.5">{latest.toFixed(1).replace(/\.0$/, '')}</div>
        </div>
        <div className="rounded-xl bg-slate-50 border border-slate-100 p-3">
          <div className="text-[11px] font-medium text-slate-500 flex items-center gap-1">
            <Award className="w-3 h-3 text-amber-500" /> Best
          </div>
          <div className="text-lg font-bold text-slate-900 mt-0.5">{best.toFixed(1).replace(/\.0$/, '')}</div>
        </div>
        <div className="rounded-xl bg-slate-50 border border-slate-100 p-3">
          <div className="text-[11px] font-medium text-slate-500">Average</div>
          <div className="text-lg font-bold text-slate-900 mt-0.5">{avg.toFixed(1)}</div>
        </div>
        <div className="rounded-xl bg-slate-50 border border-slate-100 p-3">
          <div className="text-[11px] font-medium text-slate-500">Last Delta</div>
          <div
            className={`text-lg font-bold mt-0.5 flex items-center gap-1 ${
              delta === null
                ? 'text-slate-400'
                : delta >= 0
                ? 'text-emerald-600'
                : 'text-rose-600'
            }`}
          >
            {delta === null ? (
              '—'
            ) : (
              <>
                {delta >= 0 ? <TrendingUp className="w-4 h-4" /> : <TrendingDown className="w-4 h-4" />}
                {delta > 0 ? `+${delta.toFixed(1).replace(/\.0$/, '')}` : delta.toFixed(1).replace(/\.0$/, '')}
              </>
            )}
          </div>
        </div>
      </div>

      {/* Responsive SVG Line Chart */}
      <div className="relative w-full overflow-x-auto">
        <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-52 min-w-[320px] select-none">
          {/* Gridlines & Y labels */}
          {yTicks.map((tick) => {
            const y = PAD.top + plotH - ((tick - yMin) / ySpan) * plotH
            return (
              <g key={tick}>
                <line
                  x1={PAD.left}
                  x2={W - PAD.right}
                  y1={y}
                  y2={y}
                  stroke="#e2e8f0"
                  strokeDasharray="3,3"
                />
                <text
                  x={PAD.left - 8}
                  y={y + 4}
                  textAnchor="end"
                  fontSize="10"
                  fill="#64748b"
                  fontFamily="system-ui, sans-serif"
                >
                  {tick}
                </text>
              </g>
            )
          })}

          {/* Area fill */}
          {areaPath && <path d={areaPath} fill={series.color} fillOpacity="0.1" />}

          {/* Line */}
          {points.length > 1 && (
            <path
              d={linePath}
              fill="none"
              stroke={series.color}
              strokeWidth="2.5"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          )}

          {/* Points & X labels */}
          {points.map((p, idx) => {
            const showLabel =
              points.length <= 8 ||
              idx === 0 ||
              idx === points.length - 1 ||
              idx % Math.ceil(points.length / 6) === 0
            const isHovered = hoveredIdx === idx
            return (
              <g
                key={p.mock.id}
                onMouseEnter={() => setHoveredIdx(idx)}
                onMouseLeave={() => setHoveredIdx(null)}
                onClick={() => setHoveredIdx(idx === hoveredIdx ? null : idx)}
                className="cursor-pointer"
              >
                <circle cx={p.x} cy={p.y} r="12" fill="transparent" />
                <circle
                  cx={p.x}
                  cy={p.y}
                  r={isHovered ? 6 : 4}
                  fill={isHovered ? '#ffffff' : series.color}
                  stroke={series.color}
                  strokeWidth={isHovered ? 3 : 2}
                />
                {showLabel && (
                  <text
                    x={p.x}
                    y={H - 10}
                    textAnchor="middle"
                    fontSize="10"
                    fill="#64748b"
                    fontFamily="system-ui, sans-serif"
                  >
                    {String(p.mock.mock_date).slice(5)}
                  </text>
                )}
              </g>
            )
          })}
        </svg>

        {activePoint && (
          <div className="mt-1 flex flex-wrap items-center justify-between gap-2 text-xs bg-slate-900 text-white rounded-xl px-3.5 py-2">
            <div>
              <span className="font-semibold">{activePoint.mock.label}</span>
              <span className="text-slate-400 ml-2">{activePoint.mock.mock_date}</span>
            </div>
            <div className="font-bold" style={{ color: '#a5b4fc' }}>
              {series.label}: {activePoint.val}
              {activeKey === 'total_marks' && (
                <span className="text-slate-300 font-normal ml-2">
                  (M {activePoint.mock.maths_marks} · R {activePoint.mock.reasoning_marks} · E {activePoint.mock.english_marks} · GK {activePoint.mock.gk_marks})
                </span>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  )
}

export default function MockLogView({ mocks, onRefresh, onOpenRedFlags }) {
  const [label, setLabel] = useState('')
  const [dateMode, setDateMode] = useState('auto') // auto | manual
  const [manualDate, setManualDate] = useState(getTodayISO())
  const [maths, setMaths] = useState('')
  const [reasoning, setReasoning] = useState('')
  const [english, setEnglish] = useState('')
  const [gk, setGk] = useState('')
  const [attempted, setAttempted] = useState('')
  const [correctCount, setCorrectCount] = useState('')
  const [wrongCount, setWrongCount] = useState('')
  const [percentile, setPercentile] = useState('')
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
      attempted: attempted !== '' ? Number(attempted) : null,
      correct_count: correctCount !== '' ? Number(correctCount) : null,
      wrong_count: wrongCount !== '' ? Number(wrongCount) : null,
      percentile: percentile !== '' ? Number(percentile) : null,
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
      setAttempted(''); setCorrectCount(''); setWrongCount(''); setPercentile('')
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

      {/* Score Trend Chart (v1.1) */}
      {mocks.length > 0 && <ScoreTrendChart mocks={mocks} />}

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
            <div className="flex items-center gap-2 flex-wrap">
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
          {msg ? (
            <span className={`text-xs font-medium ${msg.startsWith('Error') ? 'text-rose-600' : 'text-emerald-700'}`}>
              {msg}
            </span>
          ) : (
            <span />
          )}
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
                  <td className="px-4 py-3 text-right font-bold text-indigo-700">
                    <div>{m.total_marks}</div>
                    {(m.attempted > 0 || m.percentile != null) && (
                      <div className="text-[10px] font-medium text-slate-500 whitespace-nowrap">
                        {m.attempted > 0 && m.correct_count != null ? `${Math.round((m.correct_count / m.attempted) * 100)}% acc` : ''}
                        {m.attempted > 0 && m.correct_count != null && m.percentile != null ? ' · ' : ''}
                        {m.percentile != null ? `${m.percentile}%ile` : ''}
                      </div>
                    )}
                  </td>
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
