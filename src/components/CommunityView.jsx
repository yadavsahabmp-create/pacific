import React, { useEffect, useMemo, useRef, useState } from 'react'
import {
  MessageSquare,
  Flame,
  Send,
  Trash2,
  RefreshCw,
  CheckCircle2,
  Circle,
  BookOpen,
  PlaySquare,
  FileBarChart2,
  Clock,
  Eye,
  Edit3,
  Check,
  X,
} from 'lucide-react'
import { supabase, getTodayISO } from '../lib/supabase'

const AVATAR_COLORS = ['#4f46e5', '#059669', '#e11d48', '#d97706', '#0284c7', '#7c3aed']

function formatTime(iso) {
  try {
    return new Date(iso).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
  } catch {
    return ''
  }
}

function formatDateLabel(iso) {
  try {
    const today = getTodayISO()
    if (iso === today) return 'Today'
    return new Date(iso).toLocaleDateString([], { day: 'numeric', month: 'short' })
  } catch {
    return iso
  }
}

export default function CommunityView({ userId }) {
  const [activeTab, setActiveTab] = useState('board') // board | chat
  const [selectedDate, setSelectedDate] = useState(getTodayISO())

  // Profiles
  const [profiles, setProfiles] = useState({})
  const [editingName, setEditingName] = useState(false)
  const [nameInput, setNameInput] = useState('')
  const [colorInput, setColorInput] = useState('#4f46e5')

  // View-only Streak Panel
  const [board, setBoard] = useState([])
  const [boardLoading, setBoardLoading] = useState(false)
  const [boardError, setBoardError] = useState('')

  // Discuss Group Chat
  const [messages, setMessages] = useState([])
  const [chatLoading, setChatLoading] = useState(false)
  const [chatInput, setChatInput] = useState('')
  const [sending, setSending] = useState(false)
  const [chatError, setChatError] = useState('')
  const bottomRef = useRef(null)

  const myProfile = profiles[userId]

  async function loadProfiles() {
    const { data, error } = await supabase.from('profiles').select('user_id, display_name, avatar_color')
    if (!error && Array.isArray(data)) {
      const map = {}
      data.forEach((p) => {
        map[p.user_id] = p
      })
      setProfiles(map)
      if (map[userId]) {
        setNameInput(map[userId].display_name || '')
        setColorInput(map[userId].avatar_color || '#4f46e5')
      }
    }
  }

  async function saveMyProfile(e) {
    e.preventDefault()
    const clean = nameInput.trim().slice(0, 32)
    if (!clean) return
    const { error } = await supabase.from('profiles').upsert({
      user_id: userId,
      display_name: clean,
      avatar_color: colorInput,
      updated_at: new Date().toISOString(),
    })
    if (!error) {
      setEditingName(false)
      await Promise.all([loadProfiles(), loadBoard(selectedDate)])
    }
  }

  async function loadBoard(dateISO) {
    setBoardLoading(true)
    setBoardError('')
    try {
      const { data, error } = await supabase.rpc('get_group_daily_board', { p_date: dateISO })
      if (error) throw error
      setBoard(Array.isArray(data) ? data : [])
    } catch (err) {
      setBoardError(err?.message || 'Run supabase/migration_v1_2.sql in Supabase SQL Editor first.')
    } finally {
      setBoardLoading(false)
    }
  }

  async function loadMessages() {
    setChatLoading(true)
    setChatError('')
    try {
      const { data, error } = await supabase
        .from('group_messages')
        .select('id, user_id, body, created_at')
        .order('created_at', { ascending: true })
        .limit(120)
      if (error) throw error
      setMessages(Array.isArray(data) ? data : [])
    } catch (err) {
      setChatError(err?.message || 'Run supabase/migration_v1_2.sql in Supabase SQL Editor first.')
    } finally {
      setChatLoading(false)
    }
  }

  useEffect(() => {
    loadProfiles()
    loadMessages()
  }, [userId])

  useEffect(() => {
    loadBoard(selectedDate)
  }, [selectedDate])

  // Realtime subscription for Discuss Group chat
  useEffect(() => {
    const channel = supabase
      .channel('pacific-group-chat')
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'group_messages' },
        (payload) => {
          const msg = payload.new
          if (!msg) return
          setMessages((prev) => (prev.some((m) => m.id === msg.id) ? prev : [...prev, msg]))
        }
      )
      .on(
        'postgres_changes',
        { event: 'DELETE', schema: 'public', table: 'group_messages' },
        (payload) => {
          const oldId = payload.old?.id
          if (!oldId) return
          setMessages((prev) => prev.filter((m) => m.id !== oldId))
        }
      )
      .subscribe()

    return () => {
      supabase.removeChannel(channel)
    }
  }, [])

  useEffect(() => {
    if (activeTab === 'chat') {
      bottomRef.current?.scrollIntoView({ behavior: 'smooth' })
    }
  }, [messages.length, activeTab])

  async function handleSend(e) {
    e.preventDefault()
    const text = chatInput.trim()
    if (!text || sending) return
    setSending(true)
    setChatError('')
    try {
      const { data, error } = await supabase
        .from('group_messages')
        .insert({ user_id: userId, body: text })
        .select('id, user_id, body, created_at')
        .single()
      if (error) throw error
      if (data) {
        setMessages((prev) => (prev.some((m) => m.id === data.id) ? prev : [...prev, data]))
      }
      setChatInput('')
    } catch (err) {
      setChatError(err?.message || 'Could not send message')
    } finally {
      setSending(false)
    }
  }

  async function handleDeleteMsg(id) {
    await supabase.from('group_messages').delete().eq('id', id)
    setMessages((prev) => prev.filter((m) => m.id !== id))
  }

  const totalGroupFocus = useMemo(
    () => board.reduce((sum, s) => sum + (Number(s.focus_minutes_today) || 0), 0),
    [board]
  )

  return (
    <div className="space-y-5">
      {/* Header + Tabs */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-2xl font-bold text-slate-900">Group &amp; Streak Panel</h2>
          <p className="text-sm text-slate-500">
            View-only daily progress for everyone in Pacific + shared study discussion room.
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <div className="inline-flex bg-slate-100 p-1 rounded-xl gap-1">
            <button
              onClick={() => setActiveTab('board')}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 transition ${
                activeTab === 'board' ? 'bg-white text-indigo-700 shadow-sm' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Flame className="w-3.5 h-3.5" /> Streak Panel
            </button>
            <button
              onClick={() => setActiveTab('chat')}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 transition ${
                activeTab === 'chat' ? 'bg-white text-indigo-700 shadow-sm' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <MessageSquare className="w-3.5 h-3.5" /> Discuss Group
            </button>
          </div>

          {!editingName && (
            <button
              onClick={() => setEditingName(true)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              <Edit3 className="w-3.5 h-3.5" />
              {myProfile?.display_name || 'Set My Name'}
            </button>
          )}
        </div>
      </div>

      {/* Inline Display Name Editor */}
      {editingName && (
        <form onSubmit={saveMyProfile} className="card p-4 flex flex-wrap items-center gap-3 bg-indigo-50/40 border-indigo-200">
          <input
            value={nameInput}
            onChange={(e) => setNameInput(e.target.value)}
            placeholder="Your display name (e.g., Rahul)"
            maxLength={32}
            className="rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-sm flex-1 min-w-[160px]"
          />
          <div className="flex items-center gap-1.5">
            {AVATAR_COLORS.map((c) => (
              <button
                key={c}
                type="button"
                onClick={() => setColorInput(c)}
                className={`w-6 h-6 rounded-full border-2 ${colorInput === c ? 'border-slate-900 scale-110' : 'border-white'}`}
                style={{ backgroundColor: c }}
              />
            ))}
          </div>
          <button type="submit" className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-indigo-600 text-white text-xs font-semibold">
            <Check className="w-3.5 h-3.5" /> Save
          </button>
          <button type="button" onClick={() => setEditingName(false)} className="p-1.5 rounded-xl text-slate-500 hover:bg-slate-200">
            <X className="w-4 h-4" />
          </button>
        </form>
      )}

      {/* TAB 1: VIEW-ONLY STREAK PANEL */}
      {activeTab === 'board' && (
        <div className="space-y-4">
          <div className="card p-3.5 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-xs text-slate-600">
              <Eye className="w-4 h-4 text-indigo-600" />
              <span className="font-semibold text-slate-800">View-Only Group Status</span>
              <span className="text-slate-400">·</span>
              <span>Group Focus ({selectedDate}): <strong className="text-slate-900">{Math.round(totalGroupFocus)} min</strong></span>
            </div>

            <div className="flex items-center gap-2">
              <input
                type="date"
                value={selectedDate}
                onChange={(e) => setSelectedDate(e.target.value)}
                className="rounded-xl border border-slate-300 px-2.5 py-1 text-xs font-medium bg-white"
              />
              <button
                onClick={() => loadBoard(selectedDate)}
                disabled={boardLoading}
                className="p-1.5 rounded-xl border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 disabled:opacity-50"
                title="Refresh board"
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
                        className="w-9 h-9 rounded-full text-white font-bold text-sm flex items-center justify-center shrink-0"
                        style={{ backgroundColor: s.avatar_color || '#4f46e5' }}
                      >
                        {(s.display_name || 'S').charAt(0).toUpperCase()}
                      </div>
                      <div className="min-w-0">
                        <div className="font-bold text-sm text-slate-900 truncate">
                          {s.display_name} {isMe && <span className="text-[10px] font-semibold text-indigo-600">(You)</span>}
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
        </div>
      )}

      {/* TAB 2: DISCUSS GROUP (Realtime Chat) */}
      {activeTab === 'chat' && (
        <div className="card overflow-hidden flex flex-col" style={{ height: '65vh', minHeight: '420px' }}>
          <div className="px-4 py-3 border-b border-slate-200 bg-slate-50 flex items-center justify-between">
            <div className="text-xs font-semibold text-slate-700 flex items-center gap-1.5">
              <MessageSquare className="w-4 h-4 text-indigo-600" />
              Pacific Study Group Chat
            </div>
            <button
              onClick={loadMessages}
              disabled={chatLoading}
              className="text-xs text-slate-500 hover:text-slate-900 inline-flex items-center gap-1"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${chatLoading ? 'animate-spin' : ''}`} /> Refresh
            </button>
          </div>

          <div className="flex-1 overflow-y-auto p-4 space-y-3 bg-slate-50/40">
            {chatError && (
              <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-700 font-medium">
                {chatError}
              </div>
            )}

            {messages.length === 0 && !chatLoading && !chatError && (
              <div className="text-center text-sm text-slate-400 py-12">
                No messages yet — say hi or share today&apos;s target!
              </div>
            )}

            {messages.map((m) => {
              const isMe = m.user_id === userId
              const prof = profiles[m.user_id]
              const displayName = prof?.display_name || 'Student'
              const color = prof?.avatar_color || '#4f46e5'

              return (
                <div key={m.id} className={`flex ${isMe ? 'justify-end' : 'justify-start'}`}>
                  <div className={`max-w-[80%] space-y-1`}>
                    <div className={`flex items-center gap-1.5 text-[10px] text-slate-500 ${isMe ? 'justify-end' : ''}`}>
                      <span className="font-semibold" style={{ color: isMe ? '#4f46e5' : color }}>
                        {isMe ? 'You' : displayName}
                      </span>
                      <span>· {formatDateLabel(String(m.created_at).slice(0, 10))} {formatTime(m.created_at)}</span>
                    </div>
                    <div
                      className={`px-3.5 py-2 rounded-2xl text-sm whitespace-pre-wrap break-words relative group ${
                        isMe
                          ? 'bg-indigo-600 text-white rounded-tr-sm'
                          : 'bg-white border border-slate-200 text-slate-800 rounded-tl-sm'
                      }`}
                    >
                      {m.body}
                      {isMe && (
                        <button
                          onClick={() => handleDeleteMsg(m.id)}
                          title="Delete message"
                          className="ml-2 inline-flex opacity-60 hover:opacity-100 align-middle"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              )
            })}
            <div ref={bottomRef} />
          </div>

          <form onSubmit={handleSend} className="p-3 border-t border-slate-200 bg-white flex items-center gap-2">
            <input
              value={chatInput}
              onChange={(e) => setChatInput(e.target.value)}
              placeholder="Ask a doubt, share mock score, or drop today's target..."
              maxLength={2000}
              className="flex-1 rounded-xl border border-slate-300 px-3.5 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
            <button
              type="submit"
              disabled={sending || !chatInput.trim()}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold transition disabled:opacity-50"
            >
              <Send className="w-4 h-4" /> Send
            </button>
          </form>
        </div>
      )}
    </div>
  )
}
