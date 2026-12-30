import React, { useMemo, useState } from 'react'
import { Flag, Upload, CheckCircle2, Trash2, Image as ImageIcon } from 'lucide-react'
import { supabase } from '../lib/supabase'

const SUBJECTS = ['Maths', 'Reasoning', 'English', 'GK & GS']

export default function RedFlagView({ userId, redFlagBoxes, redFlagItems, syllabus, onRefresh }) {
  const [selectedBoxId, setSelectedBoxId] = useState(redFlagBoxes[0]?.id || null)
  const [subject, setSubject] = useState('Maths')
  const [chapter, setChapter] = useState('')
  const [notes, setNotes] = useState('')
  const [file, setFile] = useState(null)
  const [uploading, setUploading] = useState(false)
  const [filterSubject, setFilterSubject] = useState('All')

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

      const { error } = await supabase.from('red_flag_items').insert({
        red_flag_box_id: activeBox.id,
        subject,
        chapter_name: effectiveChapter,
        screenshot_path: screenshotPath,
        screenshot_url: screenshotUrl,
        notes: notes.trim(),
      })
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

  async function toggleRevised(item) {
    await supabase.from('red_flag_items').update({ is_revised: !item.is_revised }).eq('id', item.id)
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

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-bold text-slate-900">Red Flag Section</h2>
        <p className="text-sm text-slate-500">
          Every mock creates a matching Red Flag box automatically. Upload screenshots of wrong questions and tag Subject + Chapter for focused revision.
        </p>
      </div>

      {redFlagBoxes.length === 0 ? (
        <div className="card p-8 text-center space-y-2">
          <Flag className="w-8 h-8 mx-auto text-rose-400" />
          <h3 className="font-semibold text-slate-800">No Red Flag Boxes Yet</h3>
          <p className="text-sm text-slate-500">Log a mock test in the Mock Log tab — a Red Flag box will appear here automatically.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* Left: Auto-created Mock Red Flag Boxes */}
          <div className="lg:col-span-4 space-y-2">
            <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500 px-1">Mock Boxes ({redFlagBoxes.length})</h3>
            {redFlagBoxes.map((box) => {
              const count = redFlagItems.filter((i) => i.red_flag_box_id === box.id).length
              const pending = redFlagItems.filter((i) => i.red_flag_box_id === box.id && !i.is_revised).length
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
                    <span className={`text-[11px] font-semibold px-2 py-0.5 rounded-full shrink-0 ${pending ? 'bg-rose-100 text-rose-700' : 'bg-emerald-100 text-emerald-700'}`}>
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
              <div className="flex items-center justify-between">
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
                    onChange={(e) => { setSubject(e.target.value); setChapter('') }}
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

            <div className="flex items-center gap-2 flex-wrap">
              {['All', ...SUBJECTS].map((s) => (
                <button
                  key={s}
                  onClick={() => setFilterSubject(s)}
                  className={`px-3 py-1 rounded-full text-xs font-semibold border ${
                    filterSubject === s ? 'bg-slate-900 text-white border-slate-900' : 'bg-white text-slate-600 border-slate-200'
                  }`}
                >
                  {s}
                </button>
              ))}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {itemsForBox.map((it) => (
                <div key={it.id} className={`card overflow-hidden ${it.is_revised ? 'opacity-75 border-emerald-200' : ''}`}>
                  {it.screenshot_url ? (
                    <a href={it.screenshot_url} target="_blank" rel="noreferrer" className="block bg-slate-100">
                      <img src={it.screenshot_url} alt={it.chapter_name} className="w-full h-48 object-contain" />
                    </a>
                  ) : (
                    <div className="h-24 bg-slate-100 flex items-center justify-center text-slate-400 text-xs gap-1.5">
                      <ImageIcon className="w-4 h-4" /> No screenshot attached
                    </div>
                  )}
                  <div className="p-3.5 space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <span className="text-[11px] font-semibold uppercase tracking-wide text-rose-600">{it.subject}</span>
                        <h4 className="font-semibold text-sm text-slate-900">{it.chapter_name}</h4>
                      </div>
                      <button onClick={() => deleteItem(it)} className="text-slate-400 hover:text-rose-600">
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                    {it.notes && <p className="text-xs text-slate-600 bg-slate-50 rounded-lg p-2">{it.notes}</p>}
                    <button
                      onClick={() => toggleRevised(it)}
                      className={`w-full py-1.5 rounded-lg text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition ${
                        it.is_revised
                          ? 'bg-emerald-100 text-emerald-700'
                          : 'bg-slate-100 text-slate-700 hover:bg-emerald-50 hover:text-emerald-700'
                      }`}
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      {it.is_revised ? 'Revised' : 'Mark as Revised'}
                    </button>
                  </div>
                </div>
              ))}
              {itemsForBox.length === 0 && (
                <div className="col-span-full card p-6 text-center text-sm text-slate-500">
                  No wrong questions uploaded to this mock box yet.
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
