import WeeklyReportModal from './WeeklyReportModal'
import AvatarCropModal from './AvatarCropModal'
import React, { useEffect, useState } from 'react'
import {
  User,
  Save,
  LogOut,
  Flame,
  Clock,
  BookOpen,
  ClipboardList,
  AlertTriangle,
  PlayCircle,
  CheckCircle2,
  Loader2,
  AtSign,
  Camera,
  X,
} from 'lucide-react'
import { supabase } from '../lib/supabase'

const AVATAR_COLORS = [
  '#1d5a73',
  '#4f46e5',
  '#c67f28',
  '#1c6b4d',
  '#be123c',
  '#0f172a',
]

const EXAM_OPTIONS = [
  'SSC CGL',
  'SSC CHSL',
  'SSC MTS',
  'SSC CPO',
  'SSC GD',
  'SSC Selection Post',
]

function sanitizeHandle(val) {
  return val.toLowerCase().replace(/[^a-z0-9_]/g, '').slice(0, 24)
}

function getInitials(name) {
  const parts = String(name || 'S').trim().split(/\s+/).filter(Boolean)
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase()
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase()
}

export default function ProfileView({ user, streak = 0, onProfileUpdated, onSignOut }) {
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [msg, setMsg] = useState('')
  const [err, setErr] = useState('')

  const [displayName, setDisplayName] = useState('')
  const [handle, setHandle] = useState('')
  const [targetExam, setTargetExam] = useState('SSC CGL')
  const [targetYear, setTargetYear] = useState(2027)
  const [city, setCity] = useState('')
  const [bio, setBio] = useState('')
  const [avatarColor, setAvatarColor] = useState('#1d5a73')
  const [avatarUrl, setAvatarUrl] = useState('')
  const [cropSrc, setCropSrc] = useState('')
  const [showReport, setShowReport] = useState(false)
  const [memberSince, setMemberSince] = useState('')

  const [stats, setStats] = useState({
    focusMinutes: 0,
    focusCount: 0,
    recentFocus: [],
    syllabusDone: 0,
    syllabusTotal: 101,
    mocksCount: 0,
    avgScore: 0,
    bestScore: 0,
    recentMocks: [],
    redFlagsTotal: 0,
    redFlagsSolved: 0,
    lecturesWatched: 0,
    lecturesTotal: 0,
  })

  useEffect(() => {
    if (!user?.id) return
    loadAll()
  }, [user?.id])

  async function loadAll() {
    setLoading(true)
    setErr('')
    try {
      const [
        profileRes,
        focusRes,
        sylDoneRes,
        sylTotalRes,
        mocksRes,
        redFlagsRes,
        lecturesRes,
      ] = await Promise.all([
        supabase.from('profiles').select('*').eq('user_id', user.id).maybeSingle(),
        supabase
          .from('focus_sessions')
          .select('session_date, planned_minutes, completed_minutes, status, created_at')
          .eq('user_id', user.id)
          .order('created_at', { ascending: false })
          .limit(500),
        supabase
          .from('syllabus_progress')
          .select('id', { count: 'exact', head: true })
          .eq('user_id', user.id)
          .eq('is_completed', true),
        supabase.from('master_syllabus').select('id', { count: 'exact', head: true }),
        supabase
          .from('mock_logs')
          .select('label, mock_date, total_marks, maths_marks, reasoning_marks, english_marks, gk_marks')
          .eq('user_id', user.id)
          .order('mock_date', { ascending: false })
          .limit(100),
        supabase
          .from('red_flag_items')
          .select('is_resolved')
          .eq('user_id', user.id),
        supabase
          .from('lectures')
          .select('is_watched')
          .eq('user_id', user.id),
      ])

      const p = profileRes.data
      const fallbackName = String(user.email || 'Student').split('@')[0]
      setDisplayName(p?.display_name || fallbackName.charAt(0).toUpperCase() + fallbackName.slice(1))
      setHandle(p?.handle || `${sanitizeHandle(fallbackName) || 'student'}_${user.id.slice(0, 4)}`)
      setTargetExam(p?.target_exam || 'SSC CGL')
      setTargetYear(p?.target_year || 2027)
      setCity(p?.city || '')
      setBio(p?.bio || '')
      setAvatarColor(p?.avatar_color || '#1d5a73')
      setAvatarUrl(p?.avatar_url || '')
      setMemberSince(
        p?.created_at || user.created_at
          ? new Date(p?.created_at || user.created_at).toLocaleDateString('en-IN', {
              day: 'numeric',
              month: 'short',
              year: 'numeric',
            })
          : ''
      )

      const focusRows = focusRes.data || []
      const focusMinutes = focusRows.reduce((acc, r) => acc + Number(r.completed_minutes || 0), 0)

      const mockRows = mocksRes.data || []
      const totals = mockRows.map((m) => Number(m.total_marks || 0))
      const avgScore = totals.length ? totals.reduce((a, b) => a + b, 0) / totals.length : 0
      const bestScore = totals.length ? Math.max(...totals) : 0

      const rfRows = redFlagsRes.data || []
      const rfSolved = rfRows.filter((r) => r.is_resolved).length

      const lecRows = lecturesRes.data || []
      const lecWatched = lecRows.filter((l) => l.is_watched).length

      setStats({
        focusMinutes,
        focusCount: focusRows.length,
        recentFocus: focusRows.slice(0, 6),
        syllabusDone: sylDoneRes.count || 0,
        syllabusTotal: sylTotalRes.count || 101,
        mocksCount: mockRows.length,
        avgScore,
        bestScore,
        recentMocks: mockRows.slice(0, 5),
        redFlagsTotal: rfRows.length,
        redFlagsSolved: rfSolved,
        lecturesWatched: lecWatched,
        lecturesTotal: lecRows.length,
      })
    } catch (e) {
      setErr('Profile load karne mein issue aaya. Refresh karke try karo.')
    } finally {
      setLoading(false)
    }
  }

  function handleAvatarUpload(e) {
    const file = e.target.files?.[0]
    if (!file) return
    const reader = new FileReader()
    reader.onload = () => setCropSrc(String(reader.result || ''))
    reader.readAsDataURL(file)
    e.target.value = ''
  }

  async function handleSave(e) {
    e.preventDefault()
    setMsg('')
    setErr('')
    const cleanName = displayName.trim()
    const cleanHandle = sanitizeHandle(handle)

    if (!cleanName) {
      setErr('Display name empty nahi ho sakta.')
      return
    }
    if (cleanHandle.length < 3) {
      setErr('Profile ID kam se kam 3 characters (letters, numbers ya _) ka hona chahiye.')
      return
    }

    setSaving(true)
    try {
      const payload = {
        user_id: user.id,
        display_name: cleanName,
        handle: cleanHandle,
        target_exam: targetExam,
        target_year: Number(targetYear) || 2027,
        city: city.trim(),
        bio: bio.trim(),
        avatar_color: avatarColor,
        avatar_url: avatarUrl || null,
        updated_at: new Date().toISOString(),
      }

      const { error } = await supabase.from('profiles').upsert(payload, { onConflict: 'user_id' })
      if (error) {
        if (String(error.message || '').toLowerCase().includes('unique') || error.code === '23505') {
          setErr(`@${cleanHandle} already taken hai. Koi aur Profile ID try karo.`)
        } else {
          setErr(error.message || 'Save fail hua.')
        }
        return
      }

      setHandle(cleanHandle)
      setMsg('Profile ID saved! Ab ye name & ID poore Pacific panel mein sync rahega.')
      if (onProfileUpdated) {
        onProfileUpdated(payload)
      }
    } finally {
      setSaving(false)
    }
  }

  if (loading) {
    return (
      <div className="py-16 flex items-center justify-center gap-2 text-slate-500 text-sm">
        <Loader2 className="w-4 h-4 animate-spin" /> Loading your profile...
      </div>
    )
  }

  const totalHours = (stats.focusMinutes / 60).toFixed(1)
  const shortId = user?.id ? `PAC-${user.id.slice(0, 6).toUpperCase()}` : 'PAC-USER'

  return (
    <div className="space-y-6 max-w-5xl mx-auto">
      {showReport && (
        <WeeklyReportModal
          user={user}
          profileInfo={{ display_name: displayName, handle, avatar_color: avatarColor, avatar_url: avatarUrl }}
          streak={streak}
          onClose={() => setShowReport(false)}
        />
      )}
      {cropSrc && (
        <AvatarCropModal
          imageSrc={cropSrc}
          onCancel={() => setCropSrc('')}
          onSave={(cropped) => { setAvatarUrl(cropped); setCropSrc('') }}
        />
      )}
      {/* Top Banner Card */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <label className="relative w-16 h-16 rounded-full overflow-hidden ring-2 ring-slate-200 text-white font-bold text-xl grid place-items-center shadow-sm shrink-0 cursor-pointer group" style={{ backgroundColor: avatarColor }} title="Change profile photo">
            {avatarUrl ? (
              <img src={avatarUrl} alt={displayName} className="w-full h-full object-cover" />
            ) : (
              getInitials(displayName)
            )}
            <span className="absolute inset-0 bg-black/45 opacity-0 group-hover:opacity-100 transition grid place-items-center">
              <Camera className="w-5 h-5 text-white" />
            </span>
            <input type="file" accept="image/*" onChange={handleAvatarUpload} className="hidden" />
          </label>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h2 className="text-xl font-bold text-slate-900">{displayName || 'Student'}</h2>
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-700 text-xs font-semibold">
                <AtSign className="w-3 h-3" />
                {handle}
              </span>
            </div>
            <div className="text-xs text-slate-500 mt-1 flex flex-wrap items-center gap-x-3 gap-y-1">
              <span>ID: <b className="text-slate-700">{shortId}</b></span>
              <span>Target: <b className="text-slate-700">{targetExam} {targetYear}</b></span>
              {memberSince && <span>Joined {memberSince}</span>}
            </div>
            <div className="text-[11px] text-slate-400 mt-0.5">
              Private login email: {user?.email}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <button
            type="button"
            onClick={() => setShowReport(true)}
            className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 text-xs font-semibold transition"
          >
            <ClipboardList className="w-3.5 h-3.5" /> Weekly Report (PDF)
          </button>
          {onSignOut && (
          <button
            type="button"
            onClick={onSignOut}
            className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 text-xs font-semibold transition"
          >
            <LogOut className="w-3.5 h-3.5" /> Sign Out
          </button>
        )}
        </div>
      </div>

      {/* Main Grid: Edit Profile Form + Study History Stats */}
      <div className="grid grid-cols-1 lg:grid-cols-5 gap-5">
        {/* Edit Profile Form */}
        <form
          onSubmit={handleSave}
          className="lg:col-span-2 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm space-y-4"
        >
          <div className="flex items-center gap-2 border-b border-slate-100 pb-3">
            <User className="w-4 h-4 text-slate-700" />
            <h3 className="text-sm font-bold text-slate-900">Edit Profile Details</h3>
          </div>

          <div className="space-y-1">
            <label className="text-xs font-semibold text-slate-600">Display Name</label>
            <input
              type="text"
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              placeholder="e.g. Rahul Sharma"
              maxLength={40}
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900/15"
            />
          </div>

          <div className="space-y-1">
            <label className="text-xs font-semibold text-slate-600">Unique Profile ID (@handle)</label>
            <div className="flex items-center rounded-xl border border-slate-300 overflow-hidden focus-within:ring-2 focus-within:ring-slate-900/15">
              <span className="px-3 py-2 bg-slate-50 text-slate-500 text-sm font-semibold border-r border-slate-200">@</span>
              <input
                type="text"
                value={handle}
                onChange={(e) => setHandle(sanitizeHandle(e.target.value))}
                placeholder="rahul_ssc"
                className="w-full px-3 py-2 text-sm text-slate-900 focus:outline-none"
              />
            </div>
            <p className="text-[11px] text-slate-400">Sirf lowercase letters, numbers aur underscore (_).</p>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <label className="text-xs font-semibold text-slate-600">Target Exam</label>
              <select
                value={targetExam}
                onChange={(e) => setTargetExam(e.target.value)}
                className="w-full rounded-xl border border-slate-300 px-2.5 py-2 text-sm text-slate-900 bg-white focus:outline-none focus:ring-2 focus:ring-slate-900/15"
              >
                {EXAM_OPTIONS.map((ex) => (
                  <option key={ex} value={ex}>{ex}</option>
                ))}
              </select>
            </div>
            <div className="space-y-1">
              <label className="text-xs font-semibold text-slate-600">Target Year</label>
              <input
                type="number"
                min="2025"
                max="2035"
                value={targetYear}
                onChange={(e) => setTargetYear(e.target.value)}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900/15"
              />
            </div>
          </div>

          <div className="space-y-1">
            <label className="text-xs font-semibold text-slate-600">City / State (optional)</label>
            <input
              type="text"
              value={city}
              onChange={(e) => setCity(e.target.value)}
              placeholder="e.g. Bhopal, MP"
              maxLength={40}
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900/15"
            />
          </div>

          <div className="space-y-1">
            <label className="text-xs font-semibold text-slate-600">Short Goal / Bio</label>
            <textarea
              rows={2}
              value={bio}
              onChange={(e) => setBio(e.target.value)}
              placeholder="e.g. Target 160+ in Tier-1, 6 hrs daily focus."
              maxLength={140}
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-900 resize-none focus:outline-none focus:ring-2 focus:ring-slate-900/15"
            />
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-slate-600">Profile Photo</label>
            <div className="flex items-center gap-2">
              <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-300 bg-slate-50 hover:bg-slate-100 text-xs font-semibold text-slate-700 cursor-pointer">
                <Camera className="w-3.5 h-3.5" /> {avatarUrl ? 'Change Photo' : 'Upload Photo'}
                <input type="file" accept="image/*" onChange={handleAvatarUpload} className="hidden" />
              </label>
              {avatarUrl && (
                <button type="button" onClick={() => setAvatarUrl('')} className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-xs font-semibold text-rose-600 hover:bg-rose-50">
                  <X className="w-3.5 h-3.5" /> Remove
                </button>
              )}
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-slate-600">Avatar Color</label>
            <div className="flex items-center gap-2">
              {AVATAR_COLORS.map((hex) => (
                <button
                  key={hex}
                  type="button"
                  onClick={() => setAvatarColor(hex)}
                  className={`w-7 h-7 rounded-full border-2 transition ${
                    avatarColor === hex ? 'border-slate-900 scale-110' : 'border-white shadow-sm'
                  }`}
                  style={{ backgroundColor: hex }}
                  aria-label={`Select color ${hex}`}
                />
              ))}
            </div>
          </div>

          {err && (
            <div className="text-xs text-rose-700 bg-rose-50 border border-rose-200 rounded-xl px-3 py-2 font-medium">
              {err}
            </div>
          )}
          {msg && (
            <div className="text-xs text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-xl px-3 py-2 font-medium flex items-center gap-1.5">
              <CheckCircle2 className="w-3.5 h-3.5 shrink-0" /> {msg}
            </div>
          )}

          <button
            type="submit"
            disabled={saving}
            className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-sm font-semibold transition disabled:opacity-60"
          >
            {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
            {saving ? 'Saving...' : 'Save Profile'}
          </button>
        </form>

        {/* Saved Study History Summary */}
        <div className="lg:col-span-3 space-y-4">
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
            <StatCard icon={Flame} label="Focus Streak" value={`${streak}d`} color="text-orange-600" />
            <StatCard icon={Clock} label="Total Focus" value={`${totalHours} hrs`} sub={`${stats.focusCount} sessions`} color="text-sky-700" />
            <StatCard icon={BookOpen} label="Syllabus" value={`${stats.syllabusDone}/${stats.syllabusTotal}`} color="text-emerald-700" />
            <StatCard icon={ClipboardList} label="Mocks Logged" value={`${stats.mocksCount}`} sub={stats.mocksCount ? `Avg ${stats.avgScore.toFixed(1)} · Best ${stats.bestScore.toFixed(1)}` : 'No mocks yet'} color="text-indigo-700" />
            <StatCard icon={AlertTriangle} label="Red Flags" value={`${stats.redFlagsSolved}/${stats.redFlagsTotal}`} sub="Resolved" color="text-amber-600" />
            <StatCard icon={PlayCircle} label="Lectures" value={`${stats.lecturesWatched}/${stats.lecturesTotal}`} sub="Watched" color="text-rose-600" />
          </div>

          {/* Recent Mock History */}
          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-3">
              Recent Mock History
            </h3>
            {stats.recentMocks.length === 0 ? (
              <p className="text-xs text-slate-400">Abhi tak koi mock log nahi hai.</p>
            ) : (
              <div className="divide-y divide-slate-100">
                {stats.recentMocks.map((m, idx) => (
                  <div key={`${m.label}-${idx}`} className="py-2 flex items-center justify-between text-xs gap-2">
                    <div>
                      <div className="font-semibold text-slate-800">{m.label}</div>
                      <div className="text-slate-400">{m.mock_date}</div>
                    </div>
                    <div className="font-bold text-slate-900 tabular-nums">
                      {Number(m.total_marks || 0).toFixed(1)}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Recent Focus History */}
          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-3">
              Recent Focus Sessions
            </h3>
            {stats.recentFocus.length === 0 ? (
              <p className="text-xs text-slate-400">Abhi tak koi focus session logged nahi hai.</p>
            ) : (
              <div className="divide-y divide-slate-100">
                {stats.recentFocus.map((f, idx) => (
                  <div key={`${f.created_at || idx}`} className="py-2 flex items-center justify-between text-xs gap-2">
                    <div className="flex items-center gap-2">
                      <span
                        className={`w-2 h-2 rounded-full ${
                          f.status === 'completed' ? 'bg-emerald-500' : 'bg-amber-400'
                        }`}
                      />
                      <span className="font-medium text-slate-700">{f.session_date}</span>
                      <span className="text-slate-400 capitalize">
                        {String(f.status || 'completed').replace('_', ' ')}
                      </span>
                    </div>
                    <div className="font-bold text-slate-900 tabular-nums">
                      {Number(f.completed_minutes || 0).toFixed(0)} min
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}

function StatCard({ icon: Icon, label, value, sub, color }) {
  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
      <div className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-500">
        <Icon className={`w-3.5 h-3.5 ${color}`} />
        {label}
      </div>
      <div className="text-xl font-bold text-slate-900 mt-1 tabular-nums">{value}</div>
      {sub && <div className="text-[11px] text-slate-400 mt-0.5 truncate">{sub}</div>}
    </div>
  )
}
