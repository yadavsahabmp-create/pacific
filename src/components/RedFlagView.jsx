import HeatmapSection from './HeatmapSection'
import React, { useMemo, useState } from 'react'
import {
  Flag,
  Upload,
  CheckCircle2,
  Trash2,
  Image as ImageIcon,
  Layers,
  Clock,
  RotateCcw,
  Flame,
  ChevronDown,
  ChevronUp,
} from 'lucide-react'
import { supabase, getTodayISO } from '../lib/supabase'

const SUBJECTS = ['Maths', 'Reasoning', 'English', 'GK & GS']

// Spaced revision schedule:
// stage 0 (New) -> +3 days (stage 1) -> +7 days (stage 2) -> +21 days (stage 3) -> Mastered (stage 4)
const STAGE_LABELS = {
  0: 'New',
  1: '3-Day Check',
  2: '7-Day Check',
  3: '21-Day Check',
  4: 'Mastered',
}
const NEXT_INTERVAL_DAYS = {
  0: 3,
  1: 7,
  2: 21,
}

function addDaysISO(baseISO, days) {
  const [y, m, d] = baseISO.split('-').map(Number)
  const dt = new Date(Date.UTC(y, m - 1, d + days))
  return dt.toISOString().slice(0, 10)
}

function getItemStage(it) {
  if (typeof it.revision_stage === 'number') return it.revision_stage
  return it.is_revised ? 4 : 0
}

function isDueToday(it, todayISO) {
  const stage = getItemStage(it)
  if (stage >= 4 || it.is_revised) return false
  if (!it.next_review_date) return true
  return String(it.next_review_date) <= todayISO
}

function getNextButtonLabel(stage) {
  if (stage === 0) return 'Revise -> Next in 3d'
  if (stage === 1) return 'Revise -> Next in 7d'
  if (stage === 2) return 'Revise -> Next in 21d'
  if (stage === 3) return 'Mark Mastered'
  return 'Mastered'
}

export default function RedFlagView({ userId, redFlagBoxes, redFlagItems, syllabus, onRefresh }) {
  const todayISO = getTodayISO()
  const [viewMode, setViewMode] = useState('boxes') // boxes | weak | revision
  const [selectedBoxId, setSelectedBoxId] = useState(redFlagBoxes[0]?.id || null)
  const [subject, setSubject] = useState('Maths')
  const [chapter, setChapter] = useState('')
  const [notes, setNotes] = useState('')
  const [file, setFile] = useState(null)
  const [uploading, setUploading] = useState(false)
  const [filterSubject, setFilterSubject] = useState('All')
  const [revFilter, setRevFilter] = useState('due') // due | upcoming | mastered | all
  const [expandedWeakKey, setExpandedWeakKey] = useState(null)
  const [zoomImg, setZoomImg] = useState('')

  const boxById = useMemo(() => {
    const map = {}
    redFlagBoxes.forEach((b) => {
      map[b.id] = b
    })
    return map
  }, [redFlagBoxes])

  const activeBox = redFlagBoxes.find((b) => b.id === selectedBoxId) || redFlagBoxes[0]

  const chaptersForSubject = useMemo(() => {
    return syllabus
      .filter((s) => s.subject === subject)
      .sort((a, b) => a.serial_no - b.serial_no)
      .map((s) => s.chapter_name)
  }, [syllabus, subject])

  const effectiveChapter = chaptersForSubject.includes(chapter) ? chapter : chaptersForSubject[0] || ''

  const itemsForBox = useMemo(() => {
    if (!activeBox) return []
    return redFlagItems
      .filter((it) => it.red_flag_box_id === activeBox.id)
      .filter((it) => filterSubject === 'All' || it.subject === filterSubject)
  }, [redFlagItems, activeBox, filterSubject])

  // Spaced Revision counts
  const dueItems = useMemo(
    () => redFlagItems.filter((it) => isDueToday(it, todayISO)),
    [redFlagItems, todayISO]
  )
  const upcomingItems = useMemo(
    () =>
      redFlagItems.filter(
        (it) => getItemStage(it) < 4 && !it.is_revised && it.next_review_date && String(it.next_review_date) > todayISO
      ),
    [redFlagItems, todayISO]
  )
  const masteredItems = useMemo(
    () => redFlagItems.filter((it) => getItemStage(it) >= 4 || it.is_revised),
    [redFlagItems]
  )

  const revisionFilteredItems = useMemo(() => {
    let list = redFlagItems
    if (revFilter === 'due') list = dueItems
    else if (revFilter === 'upcoming') list = upcomingItems
    else if (revFilter === 'mastered') list = masteredItems
    if (filterSubject !== 'All') list = list.filter((it) => it.subject === filterSubject)
    return [...list].sort((a, b) =>
      String(a.next_review_date || '9999-12-31').localeCompare(String(b.next_review_date || '9999-12-31'))
    )
  }, [redFlagItems, dueItems, upcomingItems, masteredItems, revFilter, filterSubject])

  // Cross-Mock Weak Chapters Queue (ranked by unrevised mistakes across ALL mocks)
  const weakChapters = useMemo(() => {
    const groups = {}
    redFlagItems.forEach((it) => {
      if (filterSubject !== 'All' && it.subject !== filterSubject) return
      const key = `${it.subject}__${it.chapter_name}`
      if (!groups[key]) {
        groups[key] = {
          key,
          subject: it.subject,
          chapter_name: it.chapter_name,
          total: 0,
          pending: 0,
          due: 0,
          items: [],
          boxIds: new Set(),
        }
      }
      groups[key].total += 1
      if (getItemStage(it) < 4 && !it.is_revised) groups[key].pending += 1
      if (isDueToday(it, todayISO)) groups[key].due += 1
      groups[key].items.push(it)
      groups[key].boxIds.add(it.red_flag_box_id)
    })
    return Object.values(groups).sort((a, b) => {
      if (b.pending !== a.pending) return b.pending - a.pending
      return b.total - a.total
    })
  }, [redFlagItems, filterSubject, todayISO])

  async function handleAddFlag(e) {
    e.preventDefault()
    if (!activeBox || !effectiveChapter) return
    setUploading(true)
    try {
      let screenshotPath = null
      let screenshotUrl = null
      if (file) {
        const ext = file.name.split('.').pop() || 'png'
        const fileName = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`
        const path = `${userId}/${fileName}`
        const { error: upErr } = await supabase.storage
          .from('red-flag-screenshots')
          .upload(path, file, { cacheControl: '3600', upsert: false })
        if (upErr) throw upErr
        const { data: pub } = supabase.storage.from('red-flag-screenshots').getPublicUrl(path)
        screenshotPath = path
        screenshotUrl = pub.publicUrl
      }

      const payload = {
        red_flag_box_id: activeBox.id,
        subject,
        chapter_name: effectiveChapter,
        screenshot_path: screenshotPath,
        screenshot_url: screenshotUrl,
        notes: notes.trim(),
        revision_stage: 0,
        next_review_date: todayISO,
      }

      let { error } = await supabase.from('red_flag_items').insert(payload)
      // Graceful fallback if v1.1 migration hasn't been run yet
      if (error && /revision_stage|next_review_date/i.test(error.message || '')) {
        delete payload.revision_stage
        delete payload.next_review_date
        const retry = await supabase.from('red_flag_items').insert(payload)
        error = retry.error
      }
      if (error) throw error

      setNotes('')
      setFile(null)
      const fileInput = document.getElementById('rf-file-input')
      if (fileInput) fileInput.value = ''
      await onRefresh()
    } catch (err) {
      alert(err.message || 'Could not save red flag item')
    } finally {
      setUploading(false)
    }
  }

  async function advanceRevision(item) {
    const stage = getItemStage(item)
    if (stage >= 4) return
    const nextStage = stage + 1
    const isNowMastered = nextStage >= 4
    const nextDate = isNowMastered ? null : addDaysISO(todayISO, NEXT_INTERVAL_DAYS[stage] || 3)

    const { error } = await supabase
      .from('red_flag_items')
      .update({
        revision_stage: nextStage,
        next_review_date: nextDate,
        last_reviewed_at: new Date().toISOString(),
        is_revised: isNowMastered,
      })
      .eq('id', item.id)

    if (error && /revision_stage|next_review_date|last_reviewed_at/i.test(error.message || '')) {
      // Fallback for pre-migration DB
      await supabase.from('red_flag_items').update({ is_revised: !item.is_revised }).eq('id', item.id)
    }
    await onRefresh()
  }

  async function resetRevision(item) {
    const { error } = await supabase
      .from('red_flag_items')
      .update({
        revision_stage: 0,
        next_review_date: todayISO,
        is_revised: false,
      })
      .eq('id', item.id)

    if (error && /revision_stage|next_review_date/i.test(error.message || '')) {
      await supabase.from('red_flag_items').update({ is_revised: false }).eq('id', item.id)
    }
    await onRefresh()
  }

  async function deleteItem(item) {
    if (!confirm('Remove this wrong question?')) return
    if (item.screenshot_path) {
      await supabase.storage.from('red-flag-screenshots').remove([item.screenshot_path])
    }
    await supabase.from('red_flag_items').delete().eq('id', item.id)
    await onRefresh()
  }

  function renderItemCard(it, showSourceMock = false) {
    const stage = getItemStage(it)
    const due = isDueToday(it, todayISO)
    const box = boxById[it.red_flag_box_id]

    return (
      <div
        key={it.id}
        className={`card overflow-hidden ${
          stage >= 4 ? 'opacity-80 border-emerald-200' : due ? 'border-amber-300' : ''
        }`}
      >
        {it.screenshot_url ? (
          <a href={it.screenshot_url} target="_blank" rel="noreferrer" className="block bg-slate-100">
            <img onClick={() => setZoomImg(it.screenshot_url)} title="Tap to zoom" src={it.screenshot_url} alt={it.chapter_name} className="w-full h-48 object-contain cursor-zoom-in" />
          </a>
        ) : (
          <div className="h-24 bg-slate-100 flex items-center justify-center text-slate-400 text-xs gap-1.5">
            <ImageIcon className="w-4 h-4" /> No screenshot attached
          </div>
        )}
        <div className="p-3.5 space-y-2.5">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 flex-wrap">
                <span className="text-[11px] font-semibold uppercase tracking-wide text-rose-600">{it.subject}</span>
                <span
                  className={`text-[10px] font-semibold px-1.5 py-0.5 rounded-full ${
                    stage >= 4
                      ? 'bg-emerald-100 text-emerald-700'
                      : due
                      ? 'bg-amber-100 text-amber-800'
                      : 'bg-indigo-50 text-indigo-700'
                  }`}
                >
                  {STAGE_LABELS[stage] || 'New'}
                </span>
              </div>
              <h4 className="font-semibold text-sm text-slate-900 mt-0.5">{it.chapter_name}</h4>
              {showSourceMock && box && (
                <button
                  type="button"
                  onClick={() => {
                    setSelectedBoxId(box.id)
                    setViewMode('boxes')
                  }}
                  className="text-[11px] text-indigo-600 hover:underline mt-0.5"
                >
                  From: {box.label} ({box.flag_date})
                </button>
              )}
            </div>
            <button onClick={() => deleteItem(it)} className="text-slate-400 hover:text-rose-600 shrink-0">
              <Trash2 className="w-4 h-4" />
            </button>
          </div>

          {it.notes && <p className="text-xs text-slate-600 bg-slate-50 rounded-lg p-2">{it.notes}</p>}

          {stage < 4 && it.next_review_date && (
            <div className={`text-[11px] flex items-center gap-1 ${due ? 'text-amber-700 font-semibold' : 'text-slate-500'}`}>
              <Clock className="w-3 h-3" />
              {due ? `Due today (${it.next_review_date})` : `Next review: ${it.next_review_date}`}
            </div>
          )}

          <div className="flex items-center gap-2">
            {stage < 4 ? (
              <button
                onClick={() => advanceRevision(it)}
                className="flex-1 py-1.5 px-2.5 rounded-lg text-xs font-semibold inline-flex items-center justify-center gap-1.5 bg-slate-900 text-white hover:bg-emerald-600 transition"
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                {getNextButtonLabel(stage)}
              </button>
            ) : (
              <div className="flex-1 py-1.5 px-2.5 rounded-lg text-xs font-semibold inline-flex items-center justify-center gap-1.5 bg-emerald-100 text-emerald-700">
                <CheckCircle2 className="w-3.5 h-3.5" /> Mastered
              </div>
            )}

            {stage > 0 && (
              <button
                onClick={() => resetRevision(it)}
                title="Reset back to Stage 0 (got it wrong again)"
                className="p-1.5 rounded-lg border border-slate-200 text-slate-500 hover:text-rose-600 hover:border-rose-200 transition"
              >
                <RotateCcw className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className="space-y-5">
      {zoomImg && (
        <div
          onClick={() => setZoomImg('')}
          className="fixed inset-0 z-50 bg-black/90 backdrop-blur-sm flex items-center justify-center p-3 cursor-zoom-out"
        >
          <img
            src={zoomImg}
            alt="Zoomed screenshot"
            className="max-w-full max-h-[92vh] object-contain rounded-xl shadow-2xl"
          />
          <button
            type="button"
            onClick={() => setZoomImg('')}
            className="absolute top-4 right-4 px-3.5 py-1.5 rounded-full bg-white/90 text-slate-900 text-xs font-bold shadow"
          >
            Close ✕
          </button>
        </div>
      )}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-2xl font-bold text-slate-900">Red Flag Section</h2>
          <p className="text-sm text-slate-500">
            Mock mistakes, cross-mock Weak Chapters queue &amp; 3 / 7 / 21-day spaced revision.
          </p>
        </div>

        {/* Mode Switcher */}
        <div className="inline-flex bg-slate-100 p-1 rounded-xl gap-1 flex-wrap">
          <button
            onClick={() => setViewMode('boxes')}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 transition ${
              viewMode === 'boxes' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Flag className="w-3.5 h-3.5" /> Mock Boxes
          </button>
          <button
            onClick={() => setViewMode('weak')}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 transition ${
              viewMode === 'weak' ? 'bg-white text-rose-700 shadow-sm' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Flame className="w-3.5 h-3.5" /> Weak Chapters ({weakChapters.filter((w) => w.pending > 0).length})
          </button>
          <button
            onClick={() => setViewMode('revision')}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 transition ${
              viewMode === 'revision' ? 'bg-white text-indigo-700 shadow-sm' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Clock className="w-3.5 h-3.5" /> Due Today ({dueItems.length})
          </button>
       <button
         type="button"
         onClick={() => setViewMode('heatmap')}
         className={`px-3.5 py-2 rounded-xl text-xs font-semibold transition ${
           viewMode === 'heatmap'
             ? 'bg-slate-900 text-white shadow-sm'
             : 'text-slate-600 hover:bg-slate-100'
         }`}
       >
         Heatmap
       </button>
        </div>
      </div>

      {/* Due Today Banner */}
      {dueItems.length > 0 && viewMode !== 'revision' && (
        <button
          onClick={() => {
            setViewMode('revision')
            setRevFilter('due')
          }}
          className="w-full card p-3.5 bg-amber-50 border-amber-200 flex items-center justify-between gap-3 text-left hover:bg-amber-100/70 transition"
        >
          <div className="flex items-center gap-2.5 text-sm text-amber-900">
            <Clock className="w-4 h-4 text-amber-600 shrink-0" />
            <span>
              <strong>{dueItems.length}</strong> red flag question{dueItems.length === 1 ? ' is' : 's are'} due for spaced revision today.
            </span>
          </div>
          <span className="text-xs font-semibold text-amber-800 shrink-0">Open Queue -&gt;</span>
        </button>
      )}

      {/* Subject Filter Pills (shared across all 3 views) */}
      {redFlagItems.length > 0 && (
        <div className="flex items-center gap-2 flex-wrap">
          {['All', ...SUBJECTS].map((s) => (
            <button
              key={s}
              onClick={() => setFilterSubject(s)}
              className={`px-3 py-1 rounded-full text-xs font-semibold border transition ${
                filterSubject === s ? 'bg-slate-900 text-white border-slate-900' : 'bg-white text-slate-600 border-slate-200'
              }`}
            >
              {s}
            </button>
          ))}
        </div>
      )}

      {/* VIEW 1: WEAK CHAPTERS QUEUE (Cross-Mock) */}
      {viewMode === 'weak' && (
        <div className="space-y-3">
          {weakChapters.length === 0 ? (
            <div className="card p-8 text-center text-sm text-slate-500">
              No red flag questions tagged yet. Add wrong questions inside Mock Boxes to see your weakest chapters ranked here.
            </div>
          ) : (
            weakChapters.map((group) => {
              const isOpen = expandedWeakKey === group.key
              return (
                <div key={group.key} className="card overflow-hidden">
                  <button
                    onClick={() => setExpandedWeakKey(isOpen ? null : group.key)}
                    className="w-full p-4 flex items-center justify-between gap-3 text-left hover:bg-slate-50 transition"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-[11px] font-semibold uppercase tracking-wide text-rose-600">
                          {group.subject}
                        </span>
                        <span className="text-[11px] text-slate-400">
                          across {group.boxIds.size} mock{group.boxIds.size === 1 ? '' : 's'}
                        </span>
                      </div>
                      <h3 className="font-bold text-slate-900 text-sm mt-0.5">{group.chapter_name}</h3>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      {group.due > 0 && (
                        <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-amber-100 text-amber-800">
                          {group.due} due
                        </span>
                      )}
                      <span
                        className={`text-xs font-bold px-2.5 py-1 rounded-full ${
                          group.pending > 0 ? 'bg-rose-100 text-rose-700' : 'bg-emerald-100 text-emerald-700'
                        }`}
                      >
                        {group.pending > 0 ? `${group.pending} pending` : 'Cleared'} / {group.total}
                      </span>
                      {isOpen ? <ChevronUp className="w-4 h-4 text-slate-400" /> : <ChevronDown className="w-4 h-4 text-slate-400" />}
                    </div>
                  </button>

                  {isOpen && (
                    <div className="p-4 pt-0 border-t border-slate-100 bg-slate-50/50">
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-4">
                        {group.items.map((it) => renderItemCard(it, true))}
                      </div>
                    </div>
                  )}
                </div>
              )
            })
          )}
        </div>
      )}

      {/* VIEW 2: SPACED REVISION QUEUE (3 / 7 / 21 days) */}
      {viewMode === 'heatmap' && (
     <HeatmapSection redFlagItems={redFlagItems} syllabus={syllabus} onRefresh={onRefresh} />
   )}
   {viewMode === 'revision' && (
        <div className="space-y-4">
          <div className="flex items-center gap-2 flex-wrap">
            {[
              { id: 'due', label: `Due Today (${dueItems.length})` },
              { id: 'upcoming', label: `Upcoming (${upcomingItems.length})` },
              { id: 'mastered', label: `Mastered (${masteredItems.length})` },
              { id: 'all', label: `All (${redFlagItems.length})` },
            ].map((tab) => (
              <button
                key={tab.id}
                onClick={() => setRevFilter(tab.id)}
                className={`px-3 py-1.5 rounded-xl text-xs font-semibold border transition ${
                  revFilter === tab.id
                    ? 'bg-indigo-600 text-white border-indigo-600'
                    : 'bg-white text-slate-600 border-slate-200 hover:border-slate-300'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {revisionFilteredItems.map((it) => renderItemCard(it, true))}
            {revisionFilteredItems.length === 0 && (
              <div className="col-span-full card p-8 text-center text-sm text-slate-500">
                No questions in this revision bucket right now.
              </div>
            )}
          </div>
        </div>
      )}

      {/* VIEW 3: PER-MOCK BOXES (Original Flow + Spaced Revision) */}
      {viewMode === 'boxes' && (
        redFlagBoxes.length === 0 ? (
          <div className="card p-8 text-center space-y-2">
            <Flag className="w-8 h-8 mx-auto text-rose-400" />
            <h3 className="font-semibold text-slate-800">No Red Flag Boxes Yet</h3>
            <p className="text-sm text-slate-500">
              Log a mock test in the Mock Log tab — a Red Flag box will appear here automatically.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            {/* Left: Auto-created Mock Red Flag Boxes */}
            <div className="lg:col-span-4 space-y-2">
              <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500 px-1 flex items-center gap-1.5">
                <Layers className="w-3.5 h-3.5" /> Mock Boxes ({redFlagBoxes.length})
              </h3>
              {redFlagBoxes.map((box) => {
                const count = redFlagItems.filter((i) => i.red_flag_box_id === box.id).length
                const pending = redFlagItems.filter(
                  (i) => i.red_flag_box_id === box.id && getItemStage(i) < 4 && !i.is_revised
                ).length
                const active = activeBox?.id === box.id
                return (
                  <button
                    key={box.id}
                    onClick={() => setSelectedBoxId(box.id)}
                    className={`w-full card p-3.5 text-left transition ${
                      active ? 'border-rose-500 ring-2 ring-rose-100 bg-rose-50/40' : 'hover:border-slate-300'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="font-semibold text-sm text-slate-900">{box.label}</div>
                      <span
                        className={`text-[11px] font-semibold px-2 py-0.5 rounded-full shrink-0 ${
                          pending ? 'bg-rose-100 text-rose-700' : 'bg-emerald-100 text-emerald-700'
                        }`}
                      >
                        {pending ? `${pending} pending` : 'Clear'}
                      </span>
                    </div>
                    <div className="text-xs text-slate-500 mt-1">
                      {box.flag_date} · {count} screenshot{count === 1 ? '' : 's'}
                    </div>
                  </button>
                )
              })}
            </div>

            {/* Right: Add & Review Wrong Questions */}
            <div className="lg:col-span-8 space-y-5">
              <form onSubmit={handleAddFlag} className="card p-5 space-y-4">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <h3 className="font-semibold text-slate-900 text-sm">
                    Add Wrong Question to: <span className="text-rose-600">{activeBox?.label}</span>
                  </h3>
                  <span className="text-xs text-slate-500">{activeBox?.flag_date}</span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-600 mb-1">Subject</label>
                    <select
                      value={subject}
                      onChange={(e) => {
                        setSubject(e.target.value)
                        setChapter('')
                      }}
                      className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm bg-white"
                    >
                      {SUBJECTS.map((s) => (
                        <option key={s} value={s}>{s}</option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-600 mb-1">Chapter (From Your Syllabus)</label>
                    <select
                      value={effectiveChapter}
                      onChange={(e) => setChapter(e.target.value)}
                      className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm bg-white"
                    >
                      {chaptersForSubject.map((ch) => (
                        <option key={ch} value={ch}>{ch}</option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-600 mb-1">Screenshot (Image)</label>
                    <input
                      id="rf-file-input"
                      type="file"
                      accept="image/*"
                      onChange={(e) => setFile(e.target.files?.[0] || null)}
                      className="w-full text-xs file:mr-3 file:py-1.5 file:px-3 file:rounded-lg file:border-0 file:bg-rose-50 file:text-rose-700 file:font-semibold hover:file:bg-rose-100"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-600 mb-1">Short Note (Optional)</label>
                    <input
                      value={notes}
                      onChange={(e) => setNotes(e.target.value)}
                      placeholder="Why I got it wrong / formula to remember"
                      className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                    />
                  </div>
                </div>

                <div className="flex justify-end">
                  <button
                    type="submit"
                    disabled={uploading}
                    className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-sm font-semibold transition disabled:opacity-50"
                  >
                    <Upload className="w-4 h-4" /> {uploading ? 'Uploading...' : 'Save Red Flag'}
                  </button>
                </div>
              </form>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {itemsForBox.map((it) => renderItemCard(it, false))}
                {itemsForBox.length === 0 && (
                  <div className="col-span-full card p-6 text-center text-sm text-slate-500">
                    No wrong questions uploaded to this mock box yet.
                  </div>
                )}
              </div>
            </div>
          </div>
        )
      )}
    </div>
  )
}
