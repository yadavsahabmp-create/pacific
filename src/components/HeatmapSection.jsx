import React, { useMemo, useState } from 'react'
import { Flame, Grid3X3, AlertTriangle, CheckCircle2 } from 'lucide-react'
import { supabase } from '../lib/supabase'

const SUBJECTS = ['Maths', 'Reasoning', 'English', 'GK & GS']
const FILTERS = ['All', 'Weak Only', ...SUBJECTS]

const MISTAKE_TYPES = [
  { id: 'concept', label: 'Concept Gap', bar: 'bg-rose-500', pill: 'bg-rose-50 text-rose-700 border-rose-200', dot: 'bg-rose-500' },
  { id: 'silly', label: 'Silly Mistake', bar: 'bg-amber-500', pill: 'bg-amber-50 text-amber-800 border-amber-200', dot: 'bg-amber-500' },
  { id: 'time', label: 'Time Pressure', bar: 'bg-sky-500', pill: 'bg-sky-50 text-sky-700 border-sky-200', dot: 'bg-sky-500' },
  { id: 'guess', label: 'Wild Guess', bar: 'bg-violet-500', pill: 'bg-violet-50 text-violet-700 border-violet-200', dot: 'bg-violet-500' },
]

function getHeatClass(openCount, totalCount) {
  if (openCount >= 3) return 'bg-rose-600 text-white border-rose-700'
  if (openCount === 2) return 'bg-orange-400 text-white border-orange-500'
  if (openCount === 1) return 'bg-amber-100 text-amber-900 border-amber-300'
  if (totalCount > 0) return 'bg-emerald-50 text-emerald-800 border-emerald-200'
  return 'bg-slate-50 text-slate-600 border-slate-200'
}

export default function HeatmapSection({ redFlagItems = [], syllabus = [], onRefresh }) {
  const [filter, setFilter] = useState('All')
  const [selectedChapter, setSelectedChapter] = useState(null)
  const [savingId, setSavingId] = useState(null)
  const [tagMsg, setTagMsg] = useState('')

  const isMastered = (it) => (typeof it.revision_stage === 'number' ? it.revision_stage >= 4 : Boolean(it.is_revised))

  // Mistake type breakdown across all unresolved items
  const mistakeStats = useMemo(() => {
    const counts = { concept: 0, silly: 0, time: 0, guess: 0 }
    let openTotal = 0
    for (const it of redFlagItems) {
      if (isMastered(it)) continue
      openTotal++
      const mt = it.mistake_type && it.mistake_type in counts ? it.mistake_type : 'concept'
      counts[mt]++
    }
    return { counts, openTotal }
  }, [redFlagItems])

  // Build chapter map combining master syllabus (101) + any custom red flag chapter names
  const chapterRows = useMemo(() => {
    const map = {}
    for (const s of syllabus) {
      const subj = s.subject || 'Misc'
      const chap = s.chapter_name || s.chapter || 'General'
      const key = `${subj}::${chap.trim().toLowerCase()}`
      map[key] = {
        key,
        subject: subj,
        chapter: chap,
        openCount: 0,
        masteredCount: 0,
        items: [],
      }
    }

    for (const it of redFlagItems) {
      const subj = it.subject || 'Misc'
      const chap = (it.chapter || 'General').trim()
      const key = `${subj}::${chap.toLowerCase()}`
      if (!map[key]) {
        map[key] = {
          key,
          subject: subj,
          chapter: chap,
          openCount: 0,
          masteredCount: 0,
          items: [],
        }
      }
      map[key].items.push(it)
      if (isMastered(it)) map[key].masteredCount++
      else map[key].openCount++
    }

    return Object.values(map)
  }, [syllabus, redFlagItems])

  const visibleBySubject = useMemo(() => {
    const filtered = chapterRows.filter((row) => {
      if (filter === 'Weak Only') return row.openCount > 0
      if (SUBJECTS.includes(filter)) return row.subject === filter
      return true
    })
    const grouped = {}
    for (const s of SUBJECTS) grouped[s] = []
    for (const row of filtered) {
      if (!grouped[row.subject]) grouped[row.subject] = []
      grouped[row.subject].push(row)
    }
    // Sort weak chapters first inside each subject
    for (const k of Object.keys(grouped)) {
      grouped[k].sort((a, b) => b.openCount - a.openCount || b.masteredCount - a.masteredCount || a.chapter.localeCompare(b.chapter))
    }
    return grouped
  }, [chapterRows, filter])

  const weakCountTotal = chapterRows.filter((r) => r.openCount > 0).length
  const criticalCount = chapterRows.filter((r) => r.openCount >= 3).length

  async function updateMistakeType(itemId, newType) {
    setSavingId(itemId)
    setTagMsg('')
    try {
      const { error } = await supabase
        .from('red_flag_items')
        .update({ mistake_type: newType })
        .eq('id', itemId)
      if (error) {
        setTagMsg('Run supabase/migration_v1_5_mistake_types.sql in Supabase SQL Editor first to save mistake tags.')
      } else if (onRefresh) {
        await onRefresh()
      }
    } finally {
      setSavingId(null)
    }
  }

  return (
    <div className="space-y-5">
      {/* Top KPI + Mistake Type Stacked Bar */}
      <div className="card p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
              <Grid3X3 className="w-4 h-4 text-indigo-600" /> Mock-to-Syllabus Weak Area Heatmap
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Kis chapter aur kis mistake type se baar-baar marks kat rahe hain — ek nazar mein dekho.
            </p>
          </div>
          <div className="flex items-center gap-2 text-xs font-semibold">
            <span className="px-2.5 py-1 rounded-full bg-amber-50 border border-amber-200 text-amber-800 inline-flex items-center gap-1">
              <AlertTriangle className="w-3 h-3" /> {weakCountTotal} Weak
            </span>
            <span className="px-2.5 py-1 rounded-full bg-rose-50 border border-rose-200 text-rose-700 inline-flex items-center gap-1">
              <Flame className="w-3 h-3" /> {criticalCount} Critical (3+)
            </span>
          </div>
        </div>

        {/* Stacked Mistake Type Bar */}
        <div className="space-y-2">
          <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
            Open Mistakes Breakdown ({mistakeStats.openTotal} unresolved)
          </div>
          <div className="h-3.5 w-full rounded-full bg-slate-100 overflow-hidden flex">
            {mistakeStats.openTotal > 0 &&
              MISTAKE_TYPES.map((mt) => {
                const count = mistakeStats.counts[mt.id]
                if (!count) return null
                const pct = (count / mistakeStats.openTotal) * 100
                return (
                  <div
                    key={mt.id}
                    className={`${mt.bar} h-full transition-all`}
                    style={{ width: `${pct}%` }}
                    title={`${mt.label}: ${count} (${Math.round(pct)}%)`}
                  />
                )
              })}
          </div>
          <div className="flex flex-wrap gap-2 pt-1">
            {MISTAKE_TYPES.map((mt) => {
              const count = mistakeStats.counts[mt.id]
              const pct = mistakeStats.openTotal ? Math.round((count / mistakeStats.openTotal) * 100) : 0
              return (
                <div
                  key={mt.id}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border text-[11px] font-semibold ${mt.pill}`}
                >
                  <span className={`w-2 h-2 rounded-full ${mt.dot}`} />
                  {mt.label}: <b>{count}</b> ({pct}%)
                </div>
              )
            })}
          </div>
        </div>
      </div>

      {/* Filter Pills + Legend */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-1.5">
          {FILTERS.map((f) => (
            <button
              key={f}
              type="button"
              onClick={() => setFilter(f)}
              className={`px-3 py-1.5 rounded-full text-xs font-semibold border transition ${
                filter === f
                  ? 'bg-slate-900 border-slate-900 text-white'
                  : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
              }`}
            >
              {f}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2 text-[10px] font-semibold text-slate-500 flex-wrap">
          <span className="inline-flex items-center gap-1"><span className="w-3 h-3 rounded bg-slate-100 border border-slate-200" /> 0</span>
          <span className="inline-flex items-center gap-1"><span className="w-3 h-3 rounded bg-emerald-50 border border-emerald-200" /> Mastered</span>
          <span className="inline-flex items-center gap-1"><span className="w-3 h-3 rounded bg-amber-100 border border-amber-300" /> 1 Flag</span>
          <span className="inline-flex items-center gap-1"><span className="w-3 h-3 rounded bg-orange-400" /> 2 Flags</span>
          <span className="inline-flex items-center gap-1"><span className="w-3 h-3 rounded bg-rose-600" /> 3+ Critical</span>
        </div>
      </div>

      {tagMsg && (
        <div className="text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-xl px-4 py-2 font-medium">
          {tagMsg}
        </div>
      )}

      {/* Heatmap Grids by Subject */}
      <div className="space-y-4">
        {Object.entries(visibleBySubject).map(([subj, rows]) => {
          if (!rows.length) return null
          return (
            <div key={subj} className="card p-4 space-y-3">
              <div className="flex items-center justify-between">
                <h4 className="text-xs font-bold uppercase tracking-wider text-slate-700">{subj}</h4>
                <span className="text-[11px] text-slate-400">{rows.length} chapters</span>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {rows.map((r) => {
                  const isSelected = selectedChapter?.key === r.key
                  return (
                    <button
                      key={r.key}
                      type="button"
                      onClick={() => setSelectedChapter(isSelected ? null : r)}
                      className={`px-2.5 py-1.5 rounded-lg border text-[11px] font-medium transition text-left ${getHeatClass(
                        r.openCount,
                        r.openCount + r.masteredCount
                      )} ${isSelected ? 'ring-2 ring-slate-900 scale-[1.03]' : 'hover:opacity-90'}`}
                      title={`${r.chapter}: ${r.openCount} open, ${r.masteredCount} mastered`}
                    >
                      {r.chapter}
                      {r.openCount > 0 && <span className="ml-1.5 font-bold">({r.openCount})</span>}
                    </button>
                  )
                })}
              </div>
            </div>
          )
        })}
      </div>

      {/* Selected Chapter Detail + 1-Click Mistake Type Tagging */}
      {selectedChapter && (
        <div className="card p-5 space-y-3 border-indigo-200 bg-indigo-50/20">
          <div className="flex items-center justify-between gap-2">
            <div>
              <div className="text-xs font-bold uppercase tracking-wider text-indigo-700">
                {selectedChapter.subject}
              </div>
              <h4 className="text-base font-bold text-slate-900">{selectedChapter.chapter}</h4>
            </div>
            <button
              type="button"
              onClick={() => setSelectedChapter(null)}
              className="text-xs font-semibold text-slate-500 hover:text-slate-900"
            >
              Close
            </button>
          </div>

          {selectedChapter.items.length === 0 ? (
            <div className="text-xs text-emerald-700 font-medium inline-flex items-center gap-1.5">
              <CheckCircle2 className="w-4 h-4" /> Clean chapter — koi red flag logged nahi hai.
            </div>
          ) : (
            <div className="space-y-2">
              {selectedChapter.items.map((it) => {
                const currentType = it.mistake_type || 'concept'
                const mastered = isMastered(it)
                return (
                  <div
                    key={it.id}
                    className={`rounded-xl border p-3 bg-white flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 ${
                      mastered ? 'opacity-65 border-emerald-200' : 'border-slate-200'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-medium text-slate-800 line-clamp-2">
                        {it.notes || 'No note added — tap to tag mistake type.'}
                      </div>
                      <div className="text-[10px] text-slate-400 mt-0.5">
                        {mastered ? 'Mastered' : `Open · Next review: ${it.next_review_date || 'Due'}`}
                      </div>
                    </div>

                    {!mastered && (
                      <div className="flex items-center gap-1 flex-wrap shrink-0">
                        {MISTAKE_TYPES.map((mt) => (
                          <button
                            key={mt.id}
                            type="button"
                            disabled={savingId === it.id}
                            onClick={() => updateMistakeType(it.id, mt.id)}
                            className={`px-2 py-1 rounded-lg text-[10px] font-bold border transition ${
                              currentType === mt.id
                                ? mt.pill + ' ring-1 ring-slate-900/20'
                                : 'bg-slate-50 border-slate-200 text-slate-400 hover:text-slate-700'
                            }`}
                          >
                            {mt.label.split(' ')[0]}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                )
              })}
            </div>
          )}
        </div>
      )}
    </div>
  )
}
