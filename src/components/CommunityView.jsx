import React, { useEffect, useRef, useState } from 'react'
import {
  MessageSquare,
  Send,
  Trash2,
  RefreshCw,
} from 'lucide-react'
import { supabase, getTodayISO } from '../lib/supabase'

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
  const [profiles, setProfiles] = useState({})
  const [messages, setMessages] = useState([])
  const [chatLoading, setChatLoading] = useState(false)
  const [chatInput, setChatInput] = useState('')
  const [sending, setSending] = useState(false)
  const [chatError, setChatError] = useState('')
  const bottomRef = useRef(null)

  async function loadProfiles() {
    const { data, error } = await supabase
      .from('profiles')
      .select('user_id, display_name, avatar_color')
    if (!error && Array.isArray(data)) {
      const map = {}
      data.forEach((p) => {
        map[p.user_id] = p
      })
      setProfiles(map)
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
        .limit(150)
      if (error) throw error
      setMessages(Array.isArray(data) ? data : [])
    } catch (err) {
      setChatError(err?.message || 'Could not load Discuss Group messages.')
    } finally {
      setChatLoading(false)
    }
  }

  useEffect(() => {
    loadProfiles()
    loadMessages()
  }, [userId])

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
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [messages.length])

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

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-2xl font-bold text-slate-900">Discuss Group</h2>
          <p className="text-sm text-slate-500">
            Shared realtime study chat — ask doubts, share mock scores &amp; today&apos;s targets.
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            loadProfiles()
            loadMessages()
          }}
          disabled={chatLoading}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-600 hover:bg-slate-50 disabled:opacity-50"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${chatLoading ? 'animate-spin' : ''}`} /> Refresh
        </button>
      </div>

      <div className="card overflow-hidden flex flex-col" style={{ height: '70vh', minHeight: '460px' }}>
        <div className="px-4 py-3 border-b border-slate-200 bg-slate-50 flex items-center justify-between">
          <div className="text-xs font-semibold text-slate-700 flex items-center gap-1.5">
            <MessageSquare className="w-4 h-4 text-indigo-600" />
            Pacific Discuss Group
          </div>
          <span className="text-[11px] text-slate-400">
            {messages.length} message{messages.length === 1 ? '' : 's'}
          </span>
        </div>

        <div className="flex-1 overflow-y-auto p-4 space-y-3 bg-slate-50/40">
          {chatError && (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-700 font-medium">
              {chatError}
            </div>
          )}

          {messages.length === 0 && !chatLoading && !chatError && (
            <div className="text-center text-sm text-slate-400 py-14">
              No messages yet — say hi or drop today&apos;s study target!
            </div>
          )}

          {messages.map((m) => {
            const isMe = m.user_id === userId
            const prof = profiles[m.user_id]
            const displayName = prof?.display_name || 'Student'
            const color = prof?.avatar_color || '#4f46e5'

            return (
              <div key={m.id} className={`flex ${isMe ? 'justify-end' : 'justify-start'}`}>
                <div className="max-w-[80%] space-y-1">
                  <div className={`flex items-center gap-1.5 text-[10px] text-slate-500 ${isMe ? 'justify-end' : ''}`}>
                    <span className="font-semibold" style={{ color: isMe ? '#4f46e5' : color }}>
                      {isMe ? 'You' : displayName}
                    </span>
                    <span>· {formatDateLabel(String(m.created_at).slice(0, 10))} {formatTime(m.created_at)}</span>
                  </div>
                  <div
                    className={`px-3.5 py-2 rounded-2xl text-sm whitespace-pre-wrap break-words relative ${
                      isMe
                        ? 'bg-indigo-600 text-white rounded-tr-sm'
                        : 'bg-white border border-slate-200 text-slate-800 rounded-tl-sm'
                    }`}
                  >
                    {m.body}
                    {isMe && (
                      <button
                        type="button"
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

        <form onSubmit={handleSend} className="p-3 border-t border-slate-200 bg-white flex items-end gap-2">
          <textarea
            rows={2}
            value={chatInput}
            onChange={(e) => {
              setChatInput(e.target.value)
              e.target.style.height = 'auto'
              e.target.style.height = `${Math.min(e.target.scrollHeight, 160)}px`
            }}
            onKeyDown={(e) => {
              // Ensure Enter always creates a new line and NEVER submits the message
              if (e.key === 'Enter') {
                e.stopPropagation()
              }
            }}
            placeholder="Write a note, ask a doubt, or list today's targets... (Enter = new line)"
            maxLength={2000}
            className="flex-1 rounded-xl border border-slate-300 px-3.5 py-2 text-sm leading-relaxed resize-none overflow-y-auto focus:outline-none focus:ring-2 focus:ring-indigo-500"
            style={{ minHeight: '52px', maxHeight: '160px' }}
          />
          <button
            type="submit"
            disabled={sending || !chatInput.trim()}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold transition disabled:opacity-50 shrink-0"
          >
            <Send className="w-4 h-4" /> Send
          </button>
        </form>
      </div>
    </div>
  )
}
