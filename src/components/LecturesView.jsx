import React, { useEffect, useMemo, useRef, useState } from 'react'
import {
  Plus,
  Search,
  CheckSquare,
  Square,
  Play,
  ExternalLink,
  Trash2,
  CheckCircle2,
  X,
  ArrowLeft,
  Radio,
  ListVideo,
  Loader2,
  RefreshCw,
} from 'lucide-react'
import { supabase, getTodayISO } from '../lib/supabase'

// Decode HTML entities returned by YouTube API (e.g., Ma&#39;am -> Ma'am, &amp; -> &)
function decodeHtml(str = '') {
  if (!str) return ''
  const txt = document.createElement('textarea')
  txt.innerHTML = str
  return txt.value
}

function formatCompact(n) {
  const num = Number(n) || 0
  if (num >= 1_000_000) return `${(num / 1_000_000).toFixed(2).replace(/\.00$/, '')}M`
  if (num >= 1_000) return `${(num / 1_000).toFixed(1).replace(/\.0$/, '')}K`
  return String(num)
}

function extractYouTubeId(url) {
  const s = url.trim()
  const patterns = [
    /(?:v=|\/embed\/|youtu\.be\/|\/live\/)([A-Za-z0-9_-]{11})/,
    /^([A-Za-z0-9_-]{11})$/,
  ]
  for (const re of patterns) {
    const m = s.match(re)
    if (m) return m[1]
  }
  return null
}

function mapVideoType(liveBroadcastContent) {
  if (liveBroadcastContent === 'live') return 'live'
  if (liveBroadcastContent === 'upcoming') return 'upcoming'
  return 'recorded'
}

function mapVideoItem(item, fallbackChannel = '') {
  const videoId = item.id?.videoId || item.snippet?.resourceId?.videoId
  return {
    youtube_video_id: videoId,
    channel_id: item.snippet?.channelId || '',
    title: decodeHtml(item.snippet?.title || ''),
    description: decodeHtml(item.snippet?.description || ''),
    channel_name: decodeHtml(item.snippet?.channelTitle || fallbackChannel),
    thumbnail_url:
      item.snippet?.thumbnails?.medium?.url ||
      item.snippet?.thumbnails?.high?.url ||
      item.snippet?.thumbnails?.default?.url ||
      '',
    video_type: mapVideoType(item.snippet?.liveBroadcastContent),
  }
}

function appendUniqueVideos(existing, incoming) {
  const seen = new Set(existing.map((v) => v.youtube_video_id))
  const merged = [...existing]
  for (const v of incoming) {
    if (v.youtube_video_id && !seen.has(v.youtube_video_id)) {
      seen.add(v.youtube_video_id)
      merged.push(v)
    }
  }
  return merged
}

export default function LecturesView({ lectures, onRefresh }) {
  const today = getTodayISO()
  const [selectedDate, setSelectedDate] = useState(today)
  const [plannerOpen, setPlannerOpen] = useState(false)
  const [playingLecture, setPlayingLecture] = useState(null)
  const [expandedPlId, setExpandedPlId] = useState(null)
  const [plVideosMap, setPlVideosMap] = useState({})
  const [plLoadingId, setPlLoadingId] = useState(null)
  const [plActiveVideo, setPlActiveVideo] = useState({})

  async function toggleSavedPlaylistVideos(lec) {
    const rawId = String(lec.youtube_video_id || '').replace(/^pl_/, '')
    if (expandedPlId === lec.id) {
      setExpandedPlId(null)
      return
    }
    setExpandedPlId(lec.id)
    if (plVideosMap[rawId]) return
    setPlLoadingId(lec.id)
    try {
      const res = await fetch(`/api/youtube?endpoint=playlistItems&part=snippet&maxResults=50&playlistId=${encodeURIComponent(rawId)}`)
      const data = await res.json()
      const items = (data?.items || [])
        .map((it) => {
          const sn = it.snippet || {}
          const vid = sn.resourceId?.videoId
          if (!vid) return null
          return {
            videoId: vid,
            title: sn.title || 'Untitled Video',
            thumb: sn.thumbnails?.default?.url || `https://i.ytimg.com/vi/${vid}/default.jpg`,
            pos: (sn.position ?? 0) + 1,
          }
        })
        .filter(Boolean)
      setPlVideosMap((m) => ({ ...m, [rawId]: items }))
    } catch {
      setPlVideosMap((m) => ({ ...m, [rawId]: [] }))
    } finally {
      setPlLoadingId(null)
    }
  }
  const [syncingStatus, setSyncingStatus] = useState(false)

  // YouTube Planner states
  const [searchQuery, setSearchQuery] = useState('')
  const [activeTab, setActiveTab] = useState('all') // all | live | upcoming | completed | playlists
  const [searchResults, setSearchResults] = useState([])
  const [channelResults, setChannelResults] = useState([])
  const [playlists, setPlaylists] = useState([])
  const [activePlaylist, setActivePlaylist] = useState(null)
  const [activeChannel, setActiveChannel] = useState(null)
  const [nextPageToken, setNextPageToken] = useState(null)
  const [searching, setSearching] = useState(false)
  const [loadingMore, setLoadingMore] = useState(false)
  const [selectedMap, setSelectedMap] = useState({})
  const [pasteUrl, setPasteUrl] = useState('')
  const [pasteTitle, setPasteTitle] = useState('')
  const [pasteChannel, setPasteChannel] = useState('')
  const [pasteThumb, setPasteThumb] = useState('')
  const [pasteFetching, setPasteFetching] = useState(false)
  const [pasteMetaReady, setPasteMetaReady] = useState(false)
  const [pasteDetectedId, setPasteDetectedId] = useState('')

  function parseAnyYouTubeUrl(url) {
    const raw = String(url || '').trim()
    if (!raw) return { type: null, id: null }
    try {
      const u = new URL(raw.startsWith('http') ? raw : `https://${raw}`)
      const listId = u.searchParams.get('list')
      const vParam = u.searchParams.get('v')
      if (vParam && vParam.length >= 11) return { type: 'video', id: vParam.slice(0, 11) }
      if (u.hostname.includes('youtu.be')) {
        const seg = u.pathname.replace(/^\/+/, '').split('/')[0]
        if (seg && seg.length >= 11) return { type: 'video', id: seg.slice(0, 11) }
      }
      const m = u.pathname.match(/\/(live|shorts|embed)\/([a-zA-Z0-9_-]{11})/)
      if (m) return { type: 'video', id: m[2] }
      if (listId) return { type: 'playlist', id: listId }
    } catch {
      const v = raw.match(/(?:v=|youtu\.be\/|\/live\/|\/shorts\/)([a-zA-Z0-9_-]{11})/)
      if (v) return { type: 'video', id: v[1] }
      const p = raw.match(/[?&]list=([a-zA-Z0-9_-]+)/)
      if (p) return { type: 'playlist', id: p[1] }
    }
    return { type: null, id: null }
  }

  async function autoFetchFromUrl(rawUrl) {
    const urlStr = String(rawUrl ?? pasteUrl).trim()
    const parsed = parseAnyYouTubeUrl(urlStr)
    if (!parsed.id) {
      setPasteMetaReady(false)
      setPasteDetectedId('')
      setPlannerMsg('Valid YouTube video, live, shorts ya playlist URL paste karo.')
      return
    }
    setPasteFetching(true)
    setPlannerMsg('')
    try {
      if (parsed.type === 'video') {
        const res = await fetch(`/api/youtube?endpoint=videos&part=snippet,liveStreamingDetails&id=${encodeURIComponent(parsed.id)}`)
        const data = await res.json()
        const item = data?.items?.[0]
        if (!item) {
          setPlannerMsg('Video details nahi mile — URL check karo.')
          setPasteMetaReady(false)
          return
        }
        const sn = item.snippet || {}
        const lbc = sn.liveBroadcastContent || 'none'
        const vType = lbc === 'live' ? 'live' : lbc === 'upcoming' ? 'upcoming' : 'recorded'
        setPasteDetectedId(parsed.id)
        setPasteTitle(sn.title || '')
        setPasteChannel(sn.channelTitle || 'YouTube Creator')
        setPasteType(vType)
        setPasteThumb(sn.thumbnails?.medium?.url || sn.thumbnails?.default?.url || `https://i.ytimg.com/vi/${parsed.id}/mqdefault.jpg`)
        setPasteMetaReady(true)
      } else {
        const res = await fetch(`/api/youtube?endpoint=playlists&part=snippet&id=${encodeURIComponent(parsed.id)}`)
        const data = await res.json()
        const item = data?.items?.[0]
        if (!item) {
          setPlannerMsg('Playlist details nahi mile — public/unlisted playlist URL check karo.')
          setPasteMetaReady(false)
          return
        }
        const sn = item.snippet || {}
        setPasteDetectedId(`pl_${parsed.id}`)
        setPasteTitle(sn.title || 'YouTube Playlist')
        setPasteChannel(sn.channelTitle || 'YouTube Creator')
        setPasteType('recorded')
        setPasteThumb(sn.thumbnails?.medium?.url || sn.thumbnails?.default?.url || '')
        setPasteMetaReady(true)
      }
    } catch (err) {
      setPlannerMsg('Auto-fetch failed: ' + (err?.message || 'Try again'))
      setPasteMetaReady(false)
    } finally {
      setPasteFetching(false)
    }
  }
  const [pasteType, setPasteType] = useState('recorded')
  const [plannerMsg, setPlannerMsg] = useState('')
  const listRef = useRef(null)
  const syncedKeysRef = useRef(new Set())

  const ytApiKey = true

  const lecturesForDate = useMemo(() => {
    return lectures.filter((l) => l.lecture_date === selectedDate)
  }, [lectures, selectedDate])

  // Auto-update saved lectures status: upcoming -> live -> recorded (costs only 1 quota unit per 50 videos!)
  async function syncSavedLectureStatuses(force = false) {
    if (!ytApiKey) return
    const candidates = lecturesForDate.filter((l) =>
      force ? true : l.video_type === 'upcoming' || l.video_type === 'live'
    )
    if (candidates.length === 0) return

    const syncKey = `${selectedDate}:${candidates.map((c) => `${c.id}-${c.video_type}`).join(',')}`
    if (!force && syncedKeysRef.current.has(syncKey)) return
    syncedKeysRef.current.add(syncKey)

    setSyncingStatus(true)
    try {
      const ids = candidates.slice(0, 50).map((c) => c.youtube_video_id).join(',')
      const res = await fetch(
        `/api/youtube?endpoint=videos&part=snippet&id=${ids}`
      )
      const data = await res.json()
      if (!res.ok || !data.items) return

      const liveStatusMap = {}
      for (const item of data.items) {
        liveStatusMap[item.id] = mapVideoType(item.snippet?.liveBroadcastContent)
      }

      let updatedAny = false
      for (const lec of candidates) {
        const freshType = liveStatusMap[lec.youtube_video_id]
        if (freshType && freshType !== lec.video_type) {
          await supabase.from('lectures').update({ video_type: freshType }).eq('id', lec.id)
          updatedAny = true
        }
      }
      if (updatedAny) {
        await onRefresh()
      }
    } catch {
      // Ignore silent status sync errors
    } finally {
      setSyncingStatus(false)
    }
  }

  useEffect(() => {
    syncSavedLectureStatuses(false)
  }, [selectedDate, lectures.length])

  async function fetchChannelDetails(channelId) {
    if (!ytApiKey || !channelId) return null
    try {
      const res = await fetch(
        `/api/youtube?endpoint=channels&part=snippet,statistics&id=${channelId}`
      )
      const data = await res.json()
      const ch = data.items?.[0]
      if (!ch) return null
      return {
        channel_id: ch.id,
        channel_name: decodeHtml(ch.snippet?.title || ''),
        handle: ch.snippet?.customUrl || '',
        description: decodeHtml(ch.snippet?.description || ''),
        thumbnail_url:
          ch.snippet?.thumbnails?.medium?.url || ch.snippet?.thumbnails?.default?.url || '',
        subscribers: ch.statistics?.subscriberCount,
        video_count: ch.statistics?.videoCount,
      }
    } catch {
      return null
    }
  }

  async function fetchChannelPlaylists(channelId, pageToken = null) {
    if (!ytApiKey || !channelId) return
    if (pageToken) setLoadingMore(true)
    else {
      setSearching(true)
      setActivePlaylist(null)
      setSearchResults([])
    }
    setPlannerMsg('')
    try {
      const params = new URLSearchParams({
        part: 'snippet,contentDetails',
        channelId,
        maxResults: '50',
      })
      if (pageToken) params.set('pageToken', pageToken)

      const res = await fetch(`/api/youtube?endpoint=playlists&${params.toString()}`)
      const data = await res.json()
      if (!res.ok) throw new Error(data?.error?.message || 'Could not load playlists')

      const list = (data.items || []).map((p) => ({
        id: p.id,
        title: decodeHtml(p.snippet?.title || ''),
        thumbnail_url: p.snippet?.thumbnails?.medium?.url || '',
        item_count: p.contentDetails?.itemCount || 0,
      }))
      setPlaylists((prev) => (pageToken ? [...prev, ...list] : list))
      setNextPageToken(data.nextPageToken || null)
      if (!pageToken && list.length === 0) setPlannerMsg('No public playlists found for this channel.')
    } catch (err) {
      setPlannerMsg(err.message)
    } finally {
      setSearching(false)
      setLoadingMore(false)
    }
  }

  async function openPlaylist(pl, pageToken = null) {
    if (!ytApiKey) return
    if (pageToken) setLoadingMore(true)
    else {
      setSearching(true)
      setActivePlaylist(pl)
      setSearchResults([])
    }
    setPlannerMsg('')
    try {
      const params = new URLSearchParams({
        part: 'snippet',
        playlistId: pl.id,
        maxResults: '50',
      })
      if (pageToken) params.set('pageToken', pageToken)

      const res = await fetch(`/api/youtube?endpoint=playlistItems&${params.toString()}`)
      const data = await res.json()
      if (!res.ok) throw new Error(data?.error?.message || 'Could not load playlist videos')

      const videos = (data.items || [])
        .filter((i) => i.snippet?.resourceId?.videoId)
        .map((i) => mapVideoItem(i, activeChannel?.channel_name || ''))
      setSearchResults((prev) => (pageToken ? appendUniqueVideos(prev, videos) : videos))
      setNextPageToken(data.nextPageToken || null)
    } catch (err) {
      setPlannerMsg(err.message)
    } finally {
      setSearching(false)
      setLoadingMore(false)
    }
  }

  async function fetchVideos({ query = '', channelId = null, filter = activeTab, pageToken = null }) {
    if (!ytApiKey) {
      setPlannerMsg('Add VITE_YOUTUBE_API_KEY in .env to enable live search, or paste any YouTube URL below.')
      return
    }
    if (pageToken) setLoadingMore(true)
    else {
      setSearching(true)
      setActivePlaylist(null)
      setNextPageToken(null)
    }
    setPlannerMsg('')

    try {
      // Max 50 results per page (same quota cost as 12 or 25!)
      const params = new URLSearchParams({
        part: 'snippet',
        type: 'video',
        maxResults: '50',
      })

      if (channelId) {
        params.set('channelId', channelId)
        params.set('order', 'date')
      } else if (query.trim()) {
        params.set('q', query.trim())
      } else {
        setSearching(false)
        setLoadingMore(false)
        return
      }

      if (filter === 'live') params.set('eventType', 'live')
      else if (filter === 'upcoming') params.set('eventType', 'upcoming')
      else if (filter === 'completed') params.set('eventType', 'completed')

      if (pageToken) params.set('pageToken', pageToken)

      const res = await fetch(`/api/youtube?endpoint=search&${params.toString()}`)
      const data = await res.json()
      if (!res.ok) throw new Error(data?.error?.message || 'YouTube search failed')

      const videos = (data.items || []).filter((i) => i.id?.videoId).map((i) => mapVideoItem(i))
      setSearchResults((prev) => (pageToken ? appendUniqueVideos(prev, videos) : videos))
      setNextPageToken(data.nextPageToken || null)

      if (!pageToken && videos.length === 0) {
        setPlannerMsg(`No ${filter === 'all' ? '' : filter + ' '}videos found right now.`)
      }

      if (!pageToken && !channelId && query.trim()) {
        const chParams = new URLSearchParams({
          part: 'snippet',
          type: 'channel',
          maxResults: '4',
          q: query.trim(),
        })
        const chRes = await fetch(`/api/youtube?endpoint=search&${chParams.toString()}`)
        const chData = await chRes.json()
        if (chRes.ok) {
          setChannelResults(
            (chData.items || []).map((c) => ({
              channel_id: c.id.channelId,
              channel_name: decodeHtml(c.snippet?.channelTitle || ''),
              thumbnail_url: c.snippet?.thumbnails?.default?.url || '',
            }))
          )
        }
      } else if (!pageToken && channelId) {
        setChannelResults([])
      }
    } catch (err) {
      setPlannerMsg(err.message)
    } finally {
      setSearching(false)
      setLoadingMore(false)
    }
  }

  function handleLoadMore() {
    if (!nextPageToken || loadingMore || searching) return
    if (activePlaylist) {
      openPlaylist(activePlaylist, nextPageToken)
    } else if (activeTab === 'playlists' && activeChannel) {
      fetchChannelPlaylists(activeChannel.channel_id, nextPageToken)
    } else if (activeChannel) {
      fetchVideos({ channelId: activeChannel.channel_id, filter: activeTab, pageToken: nextPageToken })
    } else if (searchQuery.trim()) {
      fetchVideos({ query: searchQuery, channelId: null, filter: activeTab, pageToken: nextPageToken })
    }
  }

  function handleListScroll(e) {
    const el = e.currentTarget
    if (el.scrollHeight - el.scrollTop - el.clientHeight < 180) {
      handleLoadMore()
    }
  }

  function runYouTubeSearch(e) {
    e.preventDefault()
    setActiveChannel(null)
    setPlaylists([])
    setActivePlaylist(null)
    setNextPageToken(null)
    const nextFilter = activeTab === 'playlists' ? 'all' : activeTab
    setActiveTab(nextFilter)
    fetchVideos({ query: searchQuery, channelId: null, filter: nextFilter })
  }

  async function openChannel(channel) {
    setActiveTab('all')
    setPlaylists([])
    setActivePlaylist(null)
    setNextPageToken(null)
    setActiveChannel(channel)
    const [profile] = await Promise.all([
      fetchChannelDetails(channel.channel_id),
      fetchVideos({ channelId: channel.channel_id, filter: 'all' }),
    ])
    if (profile) setActiveChannel(profile)
  }

  function changeTab(nextTab) {
    setActiveTab(nextTab)
    setNextPageToken(null)
    if (nextTab === 'playlists' && activeChannel) {
      fetchChannelPlaylists(activeChannel.channel_id)
      return
    }
    if (activeChannel) {
      fetchVideos({ channelId: activeChannel.channel_id, filter: nextTab })
    } else if (searchQuery.trim()) {
      fetchVideos({ query: searchQuery, channelId: null, filter: nextTab })
    }
  }

  async function toggleTickAndAdd(video) {
    if (selectedMap[video.youtube_video_id]) return
    const { error } = await supabase.from('lectures').upsert(
      {
        lecture_date: today,
        youtube_video_id: video.youtube_video_id,
        title: video.title,
        channel_name: video.channel_name,
        thumbnail_url: video.thumbnail_url,
        video_type: video.video_type,
      },
      { onConflict: 'user_id,lecture_date,youtube_video_id' }
    )
    if (!error) {
      setSelectedMap((m) => ({ ...m, [video.youtube_video_id]: true }))
      setSelectedDate(today)
      await onRefresh()
    } else {
      setPlannerMsg(error.message)
    }
  }

  async function handlePasteAdd(e) {
    e.preventDefault()
    if (!pasteMetaReady || !pasteDetectedId) {
      await autoFetchFromUrl(pasteUrl)
      return
    }
    const { error } = await supabase.from('lectures').upsert(
      {
        lecture_date: today,
        youtube_video_id: pasteDetectedId,
        title: pasteTitle.trim() || `YouTube Class (${pasteDetectedId})`,
        channel_name: pasteChannel.trim() || 'YouTube Creator',
        thumbnail_url: pasteThumb || (pasteDetectedId.startsWith('pl_') ? '' : `https://i.ytimg.com/vi/${pasteDetectedId}/mqdefault.jpg`),
        video_type: pasteType,
      },
      { onConflict: 'user_id,lecture_date,youtube_video_id' }
    )
    if (!error) {
      setSelectedMap((m) => ({ ...m, [pasteDetectedId]: true }))
      setPasteUrl('')
      setPasteTitle('')
      setPasteChannel('')
      setPasteThumb('')
      setPasteDetectedId('')
      setPasteMetaReady(false)
      setSelectedDate(today)
      setPlannerMsg('Added to Today!')
      await onRefresh()
    } else {
      setPlannerMsg(error.message)
    }
  }

  async function toggleWatched(lec) {
    await supabase.from('lectures').update({ is_watched: !lec.is_watched }).eq('id', lec.id)
    await onRefresh()
  }

  async function deleteLecture(lec) {
    await supabase.from('lectures').delete().eq('id', lec.id)
    if (playingLecture?.id === lec.id) setPlayingLecture(null)
    await onRefresh()
  }

  const tabs = activeChannel
    ? [
        { id: 'all', label: 'Videos' },
        { id: 'live', label: 'Live' },
        { id: 'upcoming', label: 'Upcoming' },
        { id: 'completed', label: 'Past Live' },
        { id: 'playlists', label: 'Playlists' },
      ]
    : [
        { id: 'all', label: 'All Videos' },
        { id: 'live', label: 'Live Now' },
        { id: 'upcoming', label: 'Upcoming' },
        { id: 'completed', label: 'Past Live' },
      ]

  const hasLiveInResults = searchResults.some((v) => v.video_type === 'live')

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h2 className="text-2xl font-bold text-slate-900">Lectures &amp; YouTube Planner</h2>
          <p className="text-sm text-slate-500">
            50 videos per load, infinite scroll, and auto-updating Live/Upcoming/Recorded badges.
          </p>
        </div>
        <button
          onClick={() => setPlannerOpen((o) => !o)}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold transition"
        >
          {plannerOpen ? <X className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
          {plannerOpen ? 'Close Planner' : 'ADD Class'}
        </button>
      </div>

      {/* Distraction-free YouTube-Style Planner */}
      {plannerOpen && (
        <div className="card overflow-hidden border-slate-200 bg-white">
          <div className="p-4 border-b border-slate-100 bg-slate-50/70">
            <form onSubmit={runYouTubeSearch} className="flex gap-2 max-w-2xl mx-auto">
              <input
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search teacher, channel or class (e.g., Testbook, Krati Mam)"
                className="flex-1 rounded-full border border-slate-300 px-4 py-2 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
              />
              <button
                type="submit"
                disabled={searching}
                className="inline-flex items-center gap-2 px-5 py-2 rounded-full bg-slate-900 hover:bg-slate-800 text-white text-sm font-semibold shrink-0"
              >
                <Search className="w-4 h-4" /> {searching ? '...' : 'Search'}
              </button>
            </form>
          </div>

          {activeChannel && (
            <div className="px-5 pt-5 pb-2 border-b border-slate-200 bg-white">
              <button
                type="button"
                onClick={() => {
                  setActiveChannel(null)
                  setPlaylists([])
                  setActivePlaylist(null)
                  setNextPageToken(null)
                  setActiveTab('all')
                  if (searchQuery.trim()) fetchVideos({ query: searchQuery, channelId: null, filter: 'all' })
                }}
                className="inline-flex items-center gap-1 text-xs font-semibold text-slate-500 hover:text-slate-900 mb-4"
              >
                <ArrowLeft className="w-3.5 h-3.5" /> Back to Search
              </button>

              <div className="flex flex-col sm:flex-row sm:items-center gap-4 pb-4">
                <div className="relative shrink-0">
                  <div
                    className={`w-20 h-20 sm:w-24 sm:h-24 rounded-full p-0.5 ${
                      hasLiveInResults ? 'bg-gradient-to-tr from-rose-500 to-pink-500' : 'bg-slate-200'
                    }`}
                  >
                    <img
                      src={activeChannel.thumbnail_url || 'https://www.gstatic.com/youtube/img/branding/favicon/favicon_144x144.png'}
                      alt={activeChannel.channel_name}
                      className="w-full h-full rounded-full object-cover bg-white border-2 border-white"
                    />
                  </div>
                  {hasLiveInResults && (
                    <span className="absolute -bottom-1 left-1/2 -translate-x-1/2 text-[9px] font-bold uppercase px-1.5 py-0.5 rounded bg-rose-600 text-white tracking-wider">
                      LIVE
                    </span>
                  )}
                </div>

                <div className="flex-1 min-w-0 space-y-1">
                  <h3 className="text-xl sm:text-2xl font-bold text-slate-900 truncate">
                    {activeChannel.channel_name}
                  </h3>
                  <div className="text-xs text-slate-500 flex flex-wrap items-center gap-2">
                    {activeChannel.handle && <span className="font-medium text-slate-700">{activeChannel.handle}</span>}
                    {activeChannel.subscribers && <span>• {formatCompact(activeChannel.subscribers)} subscribers</span>}
                    {activeChannel.video_count && <span>• {formatCompact(activeChannel.video_count)} videos</span>}
                  </div>
                  {activeChannel.description && (
                    <p className="text-xs text-slate-600 line-clamp-2 max-w-2xl">{activeChannel.description}</p>
                  )}
                  <a
                    href={`https://www.youtube.com/channel/${activeChannel.channel_id}`}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 text-xs font-semibold text-indigo-600 hover:underline pt-1"
                  >
                    Open on YouTube <ExternalLink className="w-3 h-3" />
                  </a>
                </div>
              </div>

              <div className="flex items-center gap-6 overflow-x-auto text-sm font-semibold">
                {tabs.map((t) => {
                  const isActive = activeTab === t.id
                  return (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => changeTab(t.id)}
                      className={`pb-2.5 whitespace-nowrap border-b-2 transition inline-flex items-center gap-1.5 ${
                        isActive
                          ? 'border-slate-900 text-slate-900'
                          : 'border-transparent text-slate-500 hover:text-slate-800'
                      }`}
                    >
                      {t.id === 'live' && <Radio className="w-3.5 h-3.5 text-rose-600" />}
                      {t.id === 'playlists' && <ListVideo className="w-3.5 h-3.5" />}
                      {t.label}
                    </button>
                  )
                })}
              </div>
            </div>
          )}

          {!activeChannel && (
            <div className="px-5 pt-2 flex items-center gap-6 overflow-x-auto text-sm font-semibold border-b border-slate-200">
              {tabs.map((t) => {
                const isActive = activeTab === t.id
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => changeTab(t.id)}
                    className={`pb-2.5 whitespace-nowrap border-b-2 transition inline-flex items-center gap-1.5 ${
                      isActive
                        ? 'border-slate-900 text-slate-900'
                        : 'border-transparent text-slate-500 hover:text-slate-800'
                    }`}
                  >
                    {t.id === 'live' && <Radio className="w-3.5 h-3.5 text-rose-600" />}
                    {t.label}
                  </button>
                )
              })}
            </div>
          )}

          <div className="p-5 space-y-5">
            {channelResults.length > 0 && !activeChannel && (
              <div className="space-y-2">
                <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">Channels</div>
                <div className="flex flex-wrap gap-2">
                  {channelResults.map((ch) => (
                    <button
                      key={ch.channel_id}
                      type="button"
                      onClick={() => openChannel(ch)}
                      className="inline-flex items-center gap-2 bg-slate-50 border border-slate-200 hover:border-slate-400 rounded-full pl-1.5 pr-3.5 py-1 text-xs font-semibold text-slate-800 transition"
                    >
                      {ch.thumbnail_url && (
                        <img src={ch.thumbnail_url} alt={ch.channel_name} className="w-6 h-6 rounded-full object-cover" />
                      )}
                      <span>{ch.channel_name}</span>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {activeTab === 'playlists' && activeChannel && !activePlaylist && playlists.length > 0 && (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                {playlists.map((pl) => (
                  <button
                    key={pl.id}
                    type="button"
                    onClick={() => openPlaylist(pl)}
                    className="text-left group border border-slate-200 rounded-xl overflow-hidden hover:border-slate-400 transition bg-white"
                  >
                    <div className="relative aspect-video bg-slate-100">
                      {pl.thumbnail_url && (
                        <img src={pl.thumbnail_url} alt={pl.title} className="w-full h-full object-cover" />
                      )}
                      <span className="absolute bottom-2 right-2 bg-black/80 text-white text-[10px] font-semibold px-2 py-0.5 rounded inline-flex items-center gap-1">
                        <ListVideo className="w-3 h-3" /> {pl.item_count} videos
                      </span>
                    </div>
                    <div className="p-3">
                      <p className="text-sm font-semibold text-slate-900 line-clamp-2 group-hover:text-indigo-700">
                        {pl.title}
                      </p>
                    </div>
                  </button>
                ))}
              </div>
            )}

            {activePlaylist && (
              <div className="flex items-center justify-between bg-slate-50 border border-slate-200 rounded-xl px-4 py-2.5 text-xs">
                <span className="font-semibold text-slate-800">
                  Playlist: <span className="text-indigo-700">{activePlaylist.title}</span>
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setActivePlaylist(null)
                    setSearchResults([])
                    fetchChannelPlaylists(activeChannel.channel_id)
                  }}
                  className="text-indigo-600 font-semibold hover:underline"
                >
                  ← Back to Playlists
                </button>
              </div>
            )}

            {/* Infinite-Scroll YouTube-Style Video List (50 per page) */}
            {searchResults.length > 0 && (
              <div
                ref={listRef}
                onScroll={handleListScroll}
                className="space-y-3 max-h-[650px] overflow-y-auto pr-1"
              >
                {searchResults.map((v) => {
                  const ticked = Boolean(selectedMap[v.youtube_video_id])
                  return (
                    <div
                      key={v.youtube_video_id}
                      className="flex flex-col sm:flex-row gap-3.5 p-2.5 rounded-xl border border-slate-100 hover:bg-slate-50/80 hover:border-slate-200 transition items-start"
                    >
                      <div className="relative w-full sm:w-60 aspect-video rounded-xl overflow-hidden bg-slate-200 shrink-0">
                        <img src={v.thumbnail_url} alt={v.title} className="w-full h-full object-cover" />
                        {v.video_type !== 'recorded' && (
                          <span
                            className={`absolute bottom-2 right-2 text-[10px] font-bold uppercase px-2 py-0.5 rounded text-white inline-flex items-center gap-1 ${
                              v.video_type === 'live' ? 'bg-rose-600' : 'bg-amber-600'
                            }`}
                          >
                            {v.video_type === 'live' && <Radio className="w-3 h-3" />}
                            {v.video_type}
                          </span>
                        )}
                      </div>

                      <div className="flex-1 min-w-0 space-y-1.5">
                        <h4 className="text-sm sm:text-base font-semibold text-slate-900 leading-snug line-clamp-2">
                          {v.title}
                        </h4>
                        <button
                          type="button"
                          onClick={() => openChannel({ channel_id: v.channel_id, channel_name: v.channel_name })}
                          className="text-xs font-medium text-slate-600 hover:text-indigo-700 hover:underline inline-flex items-center gap-1"
                        >
                          {v.channel_name}
                        </button>
                        {v.description && (
                          <p className="text-xs text-slate-500 line-clamp-2">{v.description}</p>
                        )}
                      </div>

                      <button
                        type="button"
                        onClick={() => toggleTickAndAdd(v)}
                        title={ticked ? 'Added to today’s Lectures' : 'Tick to add to today’s Lectures'}
                        className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold border transition shrink-0 self-end sm:self-center ${
                          ticked
                            ? 'bg-emerald-50 border-emerald-300 text-emerald-700'
                            : 'bg-white border-slate-200 text-slate-700 hover:border-emerald-400 hover:text-emerald-700'
                        }`}
                      >
                        {ticked ? <CheckSquare className="w-4 h-4" /> : <Square className="w-4 h-4" />}
                        {ticked ? 'Added' : 'Add'}
                      </button>
                    </div>
                  )
                })}

                {loadingMore && (
                  <div className="py-4 flex items-center justify-center gap-2 text-xs text-slate-500">
                    <Loader2 className="w-4 h-4 animate-spin" /> Loading more videos...
                  </div>
                )}
              </div>
            )}

            {nextPageToken && (
              <div className="flex justify-center pt-1">
                <button
                  type="button"
                  onClick={handleLoadMore}
                  disabled={loadingMore}
                  className="inline-flex items-center gap-2 px-5 py-2 rounded-full border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 transition disabled:opacity-50"
                >
                  {loadingMore ? (
                    <>
                      <Loader2 className="w-3.5 h-3.5 animate-spin" /> Loading...
                    </>
                  ) : (
                    `Load More (${searchResults.length || playlists.length} shown)`
                  )}
                </button>
              </div>
            )}

            {plannerMsg && <p className="text-xs font-medium text-slate-600">{plannerMsg}</p>}

            <div className="border-t border-slate-200 pt-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h4 className="text-xs font-semibold text-slate-700">Auto-Fetch by YouTube URL (Video / Live / Upcoming / Playlist)</h4>
                {pasteFetching && (
                  <span className="inline-flex items-center gap-1 text-[11px] font-medium text-indigo-600">
                    <Loader2 className="w-3 h-3 animate-spin" /> Fetching details...
                  </span>
                )}
              </div>

              <form onSubmit={handlePasteAdd} className="space-y-2.5">
                <div className="flex flex-col sm:flex-row gap-2">
                  <input
                    required
                    value={pasteUrl}
                    onChange={(e) => {
                      const val = e.target.value
                      setPasteUrl(val)
                      setPasteMetaReady(false)
                      if (parseAnyYouTubeUrl(val).id) {
                        autoFetchFromUrl(val)
                      }
                    }}
                    placeholder="Paste any YouTube video, live, shorts or playlist URL..."
                    className="flex-1 rounded-xl border border-slate-300 px-3.5 py-2 text-xs bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                  <button
                    type="button"
                    disabled={pasteFetching || !pasteUrl.trim()}
                    onClick={() => autoFetchFromUrl(pasteUrl)}
                    className="px-4 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 disabled:opacity-50"
                  >
                    Fetch Details
                  </button>
                  <button
                    type="submit"
                    disabled={pasteFetching || !pasteMetaReady}
                    className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold disabled:opacity-50"
                  >
                    Add to Today
                  </button>
                </div>

                {pasteMetaReady && (
                  <div className="flex flex-col sm:flex-row sm:items-center gap-3 p-3 rounded-xl bg-emerald-50/60 border border-emerald-200">
                    {pasteThumb && (
                      <img src={pasteThumb} alt="" className="w-24 h-14 rounded-lg object-cover border border-slate-200 shrink-0" />
                    )}
                    <div className="min-w-0 flex-1 space-y-0.5">
                      <div className="text-xs font-bold text-slate-900 line-clamp-1">{pasteTitle}</div>
                      <div className="text-[11px] text-slate-600 flex flex-wrap items-center gap-2">
                        <span>{pasteChannel}</span>
                        <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                          pasteType === 'live'
                            ? 'bg-rose-100 text-rose-700'
                            : pasteType === 'upcoming'
                            ? 'bg-amber-100 text-amber-700'
                            : 'bg-slate-200 text-slate-700'
                        }`}>
                          {pasteDetectedId.startsWith('pl_') ? 'Playlist' : pasteType}
                        </span>
                      </div>
                    </div>
                  </div>
                )}
              </form>
            </div>
          </div>
        </div>
      )}

      {/* Date Filter Bar + Live Status Sync Button */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2 text-sm">
          <label className="font-medium text-slate-700">View Lectures for Date:</label>
          <input
            type="date"
            value={selectedDate}
            onChange={(e) => setSelectedDate(e.target.value)}
            className="rounded-xl border border-slate-300 px-3 py-1.5 text-sm bg-white"
          />
          {selectedDate !== today && (
            <button onClick={() => setSelectedDate(today)} className="text-xs font-semibold text-indigo-600 hover:underline">
              Jump to Today
            </button>
          )}
        </div>
        <div className="flex items-center gap-3">
          {ytApiKey && lecturesForDate.length > 0 && (
            <button
              type="button"
              onClick={() => syncSavedLectureStatuses(true)}
              disabled={syncingStatus}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-indigo-600 hover:underline disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${syncingStatus ? 'animate-spin' : ''}`} />
              {syncingStatus ? 'Updating status...' : 'Refresh Live/Recorded Status'}
            </button>
          )}
          <span className="text-xs text-slate-500">
            {lecturesForDate.length} video{lecturesForDate.length === 1 ? '' : 's'} saved on {selectedDate}
          </span>
        </div>
      </div>

      {/* Only Manually Added Videos Shown */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
        {lecturesForDate.map((lec) => (
          <div key={lec.id} className="card overflow-hidden flex flex-col">
            {playingLecture?.id === lec.id ? (
              <div className="relative bg-black aspect-video w-full">
                <iframe
                  className="w-full h-full"
                  src={
                    plActiveVideo[lec.id]
                      ? `https://www.youtube.com/embed/${encodeURIComponent(plActiveVideo[lec.id])}?autoplay=1&rel=0&origin=${encodeURIComponent(window.location.origin)}`
                      : String(lec.youtube_video_id || '').startsWith('pl_')
                      ? `https://www.youtube.com/embed/videoseries?list=${encodeURIComponent(lec.youtube_video_id.slice(3))}&autoplay=1&rel=0`
                      : `https://www.youtube.com/embed/${encodeURIComponent(lec.youtube_video_id)}?autoplay=1&rel=0&origin=${encodeURIComponent(window.location.origin)}`
                  }
                  title={lec.title}
                  referrerPolicy="strict-origin-when-cross-origin"
                  allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                  allowFullScreen
                />
                <button
                  type="button"
                  onClick={(e) => { e.stopPropagation(); setPlayingLecture(null) }}
                  className="absolute top-2 right-2 p-1 rounded-full bg-black/70 hover:bg-black text-white"
                  title="Close player"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            ) : (
            <div className="relative bg-slate-200 aspect-video cursor-pointer group" onClick={() => setPlayingLecture(lec)}>
              <img
                src={lec.thumbnail_url || `https://i.ytimg.com/vi/${lec.youtube_video_id}/mqdefault.jpg`}
                alt={lec.title}
                className="w-full h-full object-cover"
              />
              <div className="absolute inset-0 bg-black/30 group-hover:bg-black/45 flex items-center justify-center transition">
                <div className="w-12 h-12 rounded-full bg-white/95 text-slate-900 flex items-center justify-center shadow">
                  <Play className="w-5 h-5 fill-current ml-0.5" />
                </div>
              </div>
              <span
                className={`absolute top-2 left-2 text-[10px] font-bold uppercase px-2 py-0.5 rounded text-white ${
                  lec.video_type === 'live' ? 'bg-rose-600' : lec.video_type === 'upcoming' ? 'bg-amber-600' : 'bg-black/75'
                }`}
              >
                {lec.video_type}
              </span>
            </div>
            )}
            <div className="p-3.5 flex-1 flex flex-col justify-between gap-3">
              <div>
                <h4 className="font-semibold text-sm text-slate-900 line-clamp-2">{lec.title}</h4>
                <p className="text-xs text-slate-500 mt-1">Creator: {lec.channel_name}</p>
              </div>
              <div className="flex items-center justify-between gap-2">
                <button
                  onClick={() => toggleWatched(lec)}
                  className={`flex-1 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center justify-center gap-1.5 ${
                    lec.is_watched ? 'bg-emerald-100 text-emerald-700' : 'bg-slate-100 text-slate-700 hover:bg-emerald-50'
                  }`}
                >
                  <CheckCircle2 className="w-3.5 h-3.5" /> {lec.is_watched ? 'Watched' : 'Mark Watched'}
                </button>
                <button onClick={() => deleteLecture(lec)} className="p-1.5 text-slate-400 hover:text-rose-600" title="Remove">
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>
          </div>
        ))}
        {lecturesForDate.length === 0 && (
          <div className="col-span-full card p-8 text-center text-sm text-slate-500">
            No lectures saved for <b>{selectedDate}</b>. Click <b>ADD Class</b> to select videos distraction-free.
          </div>
        )}
      </div>
    </div>
  )
}