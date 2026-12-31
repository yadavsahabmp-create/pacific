import StreakBoardSection from './components/StreakBoardSection'
import { User } from 'lucide-react'
import React, { useCallback, useEffect, useMemo, useState } from 'react'
import {
  Home,
  CalendarDays,
  BookOpen,
  FileCheck2,
  Flag,
  Timer,
  Keyboard,
  PlaySquare,
  LogOut,
  Loader2,
  Users,
} from 'lucide-react'
import { supabase, isSupabaseConfigured, getTodayISO } from './lib/supabase'
import defaultSyllabus from './data/defaultSyllabus.json'
import AuthView from './components/AuthView'
import Dashboard from './components/Dashboard'
import CalendarView from './components/CalendarView'
import SyllabusView from './components/SyllabusView'
import MockLogView from './components/MockLogView'
import RedFlagView from './components/RedFlagView'
import FocusLockView from './components/FocusLockView'
import ProfileView from './components/ProfileView'
import DrillDestView from './components/DrillDestView'
import LecturesView from './components/LecturesView'
import CommunityView from './components/CommunityView'

const NAV_ITEMS = [
  { id: 'profile', label: 'Profile', icon: User },
  { id: 'home', label: 'Home', icon: Home },
  { id: 'calendar', label: 'Calendar', icon: CalendarDays },
  { id: 'syllabus', label: 'Syllabus', icon: BookOpen },
  { id: 'mocks', label: 'Mock Log', icon: FileCheck2 },
  { id: 'redflag', label: 'Red Flags', icon: Flag },
  { id: 'focus', label: 'Focus Lock', icon: Timer },
  { id: 'drill', label: 'Drill & DEST', icon: Keyboard },
  { id: 'lectures', label: 'Lectures', icon: PlaySquare },
  { id: 'group', label: 'Discuss Group', icon: Users },
]

function computeStreak(sessions) {
  const uniqueDates = new Set(sessions.map((s) => s.session_date))
  if (uniqueDates.size === 0) return 0
  let streak = 0
  const cursor = new Date(`${getTodayISO()}T00:00:00`)
  const todayStr = getTodayISO()
  // Allow streak to continue if user hasn't finished today's session yet but studied yesterday
  if (!uniqueDates.has(todayStr)) {
    cursor.setDate(cursor.getDate() - 1)
  }
  while (true) {
    const offset = cursor.getTimezoneOffset() * 60000
    const iso = new Date(cursor.getTime() - offset).toISOString().slice(0, 10)
    if (uniqueDates.has(iso)) {
      streak += 1
      cursor.setDate(cursor.getDate() - 1)
    } else {
      break
    }
  }
  return streak
}

export default function App() {
  const [session, setSession] = useState(null)
  const [authLoading, setAuthLoading] = useState(true)
  const [profileInfo, setProfileInfo] = useState(null)
  const [unreadChat, setUnreadChat] = useState(0)
  const [activeTab, setActiveTab] = useState('home')

  useEffect(() => {
    if (!session?.user?.id) { setProfileInfo(null); return }
    supabase
      .from('profiles')
      .select('display_name, handle, avatar_color, avatar_url')
      .eq('user_id', session.user.id)
      .maybeSingle()
      .then(({ data }) => { if (data) setProfileInfo(data) })
  }, [session?.user?.id])

  useEffect(() => {
    if (!session?.user?.id) { setUnreadChat(0); return }
    const uid = session.user.id
    const lsKey = `pacific_discuss_last_seen_${uid}`

    if (activeTab === 'group') {
      try { localStorage.setItem(lsKey, new Date().toISOString()) } catch {}
      setUnreadChat(0)
      return
    }

    let lastSeen = null
    try { lastSeen = localStorage.getItem(lsKey) } catch {}
    if (!lastSeen) {
      lastSeen = new Date().toISOString()
      try { localStorage.setItem(lsKey, lastSeen) } catch {}
    }

    supabase
      .from('group_messages')
      .select('id', { count: 'exact', head: true })
      .neq('user_id', uid)
      .gt('created_at', lastSeen)
      .then(({ count }) => { if (typeof count === 'number') setUnreadChat(count) })

    const ch = supabase
      .channel('pacific-unread-badge')
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'group_messages' },
        (payload) => {
          if (payload.new?.user_id && payload.new.user_id !== uid) {
            setUnreadChat((c) => c + 1)
          }
        }
      )
      .subscribe()

    return () => { supabase.removeChannel(ch) }
  }, [session?.user?.id, activeTab])
  const [dataLoading, setDataLoading] = useState(false)

  const [syllabus, setSyllabus] = useState([])
  const [mocks, setMocks] = useState([])
  const [redFlagBoxes, setRedFlagBoxes] = useState([])
  const [redFlagItems, setRedFlagItems] = useState([])
  const [focusSessions, setFocusSessions] = useState([])
  const [lectures, setLectures] = useState([])

  useEffect(() => {
    if (!isSupabaseConfigured) {
      setAuthLoading(false)
      return
    }
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session)
      setAuthLoading(false)
    })
    const { data: listener } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      setSession(nextSession)
    })
    return () => listener?.subscription?.unsubscribe()
  }, [])

  const loadAllData = useCallback(async (user) => {
    if (!user) return
    setDataLoading(true)
    try {
      const [sylRes, mockRes, boxRes, itemRes, focusRes, lecRes] = await Promise.all([
        supabase.from('syllabus_progress').select('*').order('serial_no', { ascending: true }),
        supabase.from('mock_logs').select('*').order('mock_date', { ascending: false }).order('created_at', { ascending: false }),
        supabase.from('red_flag_boxes').select('*').order('flag_date', { ascending: false }).order('created_at', { ascending: false }),
        supabase.from('red_flag_items').select('*').order('created_at', { ascending: false }),
        supabase.from('focus_sessions').select('*').order('session_date', { ascending: false }),
        supabase.from('lectures').select('*').order('lecture_date', { ascending: false }).order('created_at', { ascending: true }),
      ])

      let sylData = sylRes.data || []
      // First login for a new student: auto-seed their private copy of the 101-chapter syllabus
      if (sylData.length === 0 && !sylRes.error) {
        const rows = defaultSyllabus.map((item) => ({
          user_id: user.id,
          subject: item.subject,
          section: item.section,
          serial_no: item.serial_no,
          chapter_name: item.chapter_name,
          source_1: item.source_1,
          source_2: item.source_2,
          is_completed: false,
        }))
        const { data: inserted } = await supabase
          .from('syllabus_progress')
          .upsert(rows, { onConflict: 'user_id,subject,serial_no' })
          .select('*')
        sylData = inserted || []
      }

      setSyllabus(sylData)
      setMocks(mockRes.data || [])
      setRedFlagBoxes(boxRes.data || [])
      setRedFlagItems(itemRes.data || [])
      setFocusSessions(focusRes.data || [])
      setLectures(lecRes.data || [])
    } finally {
      setDataLoading(false)
    }
  }, [])

  useEffect(() => {
    if (session?.user) {
      loadAllData(session.user)
    }
  }, [session?.user, loadAllData])

  const streak = useMemo(() => computeStreak(focusSessions), [focusSessions])
  const pendingRedFlags = useMemo(
    () => redFlagItems.filter((i) => !i.is_revised).length,
    [redFlagItems]
  )

  if (authLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center text-slate-500 gap-2">
        <Loader2 className="w-5 h-5 animate-spin" /> Loading Pacific...
      </div>
    )
  }


  if (!session) return <AuthView />

  const handleSignOut = () => supabase.auth.signOut()

  return (
    <div className="min-h-screen flex flex-col md:flex-row bg-slate-50">
      {/* Desktop Sidebar */}
      <aside className="hidden md:flex md:flex-col md:w-60 bg-white border-r border-slate-200 p-4 shrink-0 sticky top-0 h-screen">
        <div className="flex flex-col items-start px-2 pb-5 border-b border-slate-100">
          <img src="/pacific-logo.png" alt="Pacific" className="h-11 w-auto object-contain" />
          <div className="text-xs font-medium text-slate-500 mt-1 tracking-wide">SSC Study Panel v1</div>
        </div>

        <nav className="flex-1 py-4 space-y-1">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon
            const active = activeTab === item.id
            return (
              <button
                key={item.id}
                onClick={() => setActiveTab(item.id)}
                className={`w-full flex items-center justify-between px-3 py-2.5 rounded-xl text-sm font-medium transition ${
                  active
                    ? 'bg-indigo-50 text-indigo-700 font-semibold'
                    : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                }`}
              >
                <span className="flex items-center gap-2.5">
                  <Icon className="w-4 h-4" />
                  {item.label}
                </span>
                {item.id === 'redflag' && pendingRedFlags > 0 && (
                  <span className="text-[10px] font-bold bg-rose-100 text-rose-700 px-1.5 py-0.5 rounded-full">
                    {pendingRedFlags}
                  </span>
                )}
                {item.id === 'group' && unreadChat > 0 && (
                  <span className="text-[10px] font-bold bg-rose-500 text-white px-1.5 py-0.5 rounded-full min-w-[18px] text-center">
                    {unreadChat > 99 ? '99+' : unreadChat}
                  </span>
                )}
              </button>
            )
          })}
        </nav>

        <div className="pt-3 border-t border-slate-100 space-y-2">
          <button
            type="button"
            onClick={() => setActiveTab('profile')}
            className="w-full flex items-center gap-2.5 px-2 py-1.5 rounded-xl hover:bg-slate-100 transition text-left"
          >
            <div
              className="w-7 h-7 rounded-full overflow-hidden text-white text-[11px] font-bold flex items-center justify-center shrink-0 ring-1 ring-slate-200"
              style={{ backgroundColor: profileInfo?.avatar_color || '#1d5a73' }}
            >
              {profileInfo?.avatar_url ? (
                <img src={profileInfo.avatar_url} alt={profileInfo.display_name} className="w-full h-full object-cover" />
              ) : (
                (profileInfo?.display_name || session.user.email || 'S').slice(0, 2).toUpperCase()
              )}
            </div>
            <div className="min-w-0">
              <div className="text-xs font-semibold text-slate-800 truncate">
                {profileInfo?.display_name || session.user.email.split('@')[0]}
              </div>
              <div className="text-[10px] text-slate-500 truncate">
                {profileInfo?.handle ? `@${profileInfo.handle}` : 'Set Profile ID'}
              </div>
            </div>
          </button>
          <button
            onClick={handleSignOut}
            className="w-full flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-semibold text-slate-600 hover:bg-rose-50 hover:text-rose-600 transition"
          >
            <LogOut className="w-4 h-4" /> Sign Out
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <main className="flex-1 p-4 sm:p-6 lg:p-8 pb-24 md:pb-8 max-w-7xl w-full mx-auto">
        {dataLoading && syllabus.length === 0 ? (
          <div className="py-20 flex flex-col items-center justify-center text-slate-500 gap-2 text-sm">
            <Loader2 className="w-6 h-6 animate-spin text-indigo-600" />
            Setting up your Pacific workspace...
          </div>
        ) : (
          <>
            {activeTab === 'home' && (
              <div className="space-y-8">
              <Dashboard
                userEmail={session.user.email}
                syllabus={syllabus}
                mocks={mocks}
                redFlagsCount={pendingRedFlags}
                streak={streak}
                lectures={lectures}
                onNavigate={setActiveTab}
              />
              <StreakBoardSection userId={session.user.id} />
            </div>
            )}
            {activeTab === 'calendar' && (
              <CalendarView mocks={mocks} focusSessions={focusSessions} lectures={lectures} />
            )}
            {activeTab === 'syllabus' && (
              <SyllabusView syllabus={syllabus} onRefresh={() => loadAllData(session.user)} />
            )}
            {activeTab === 'mocks' && (
              <MockLogView
                mocks={mocks}
                onRefresh={() => loadAllData(session.user)}
                onOpenRedFlags={() => setActiveTab('redflag')}
              />
            )}
            {activeTab === 'redflag' && (
              <RedFlagView
                userId={session.user.id}
                redFlagBoxes={redFlagBoxes}
                redFlagItems={redFlagItems}
                syllabus={syllabus}
                onRefresh={() => loadAllData(session.user)}
              />
            )}
            {activeTab === 'profile' && (
            <ProfileView user={session.user} streak={streak} onProfileUpdated={setProfileInfo} onSignOut={handleSignOut} />
          )}
          {activeTab === 'focus' && (
              <FocusLockView
                streak={streak}
                focusSessions={focusSessions}
                onRefresh={() => loadAllData(session.user)}
              />
            )}
            {activeTab === 'drill' && <DrillDestView />}
            {activeTab === 'lectures' && (
              <LecturesView lectures={lectures} onRefresh={() => loadAllData(session.user)} />
            )}
            {activeTab === 'group' && (
              <CommunityView userId={session.user.id} />
            )}
          </>
        )}
      </main>

      {/* Mobile Bottom Nav */}
      <nav className="md:hidden fixed bottom-0 inset-x-0 bg-white border-t border-slate-200 flex overflow-x-auto px-1 py-1.5 z-40">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon
          const active = activeTab === item.id
          return (
            <button
              key={item.id}
              onClick={() => setActiveTab(item.id)}
              className={`flex-1 min-w-[60px] flex flex-col items-center gap-0.5 py-1.5 rounded-lg text-[10px] font-medium ${
                active ? 'text-indigo-600 bg-indigo-50' : 'text-slate-500'
              }`}
            >
              <Icon className="w-4 h-4" />
              <span className="truncate">{item.label.split(' ')[0]}</span>
            </button>
          )
        })}
      </nav>
    </div>
  )
}
