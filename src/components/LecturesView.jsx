import React, { useMemo, useState } from 'react'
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
} from 'lucide-react'
import { supabase, getTodayISO } from '../lib/supabase'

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

function mapVideoItem(item) {
  const liveStatus = item.snippet?.liveBroadcastContent
  return {
    youtube_video_id: item.id.videoId,
    channel_id: item.snippet.channelId,
    title: item.snippet.title,
    channel_name: item.snippet.channelTitle,
    thumbnail_url: item.snippet.thumbnails?.medium?.url || '',
    video_type: liveStatus === 'live' ? 'live' : liveStatus === 'upcoming' ? 'upcoming' : 'recorded',
  }
}

export default function LecturesView({ lectures, onRefresh }) {
  const today = getTodayISO()
  const [selectedDate, setSelectedDate] = useState(today)
  const [plannerOpen, setPlannerOpen] = useState(false)
  const [playingLecture, setPlayingLecture] = useState(null)

  // YouTube Planner states
  const [searchQuery, setSearchQuery] = useState('')
  const [eventFilter, setEventFilter] = useState('all') // all | live | upcoming | completed
  const [searchResults, setSearchResults] = useState([])
  const [channelResults, setChannelResults] = useState([])
  const [activeChannel, setActiveChannel] = useState(null) // { channel_id, channel_name }
  const [searching, setSearching] = useState(false)
  const [selectedMap, setSelectedMap] = useState({})
  const [pasteUrl, setPasteUrl] = useState('')
  const [pasteTitle, setPasteTitle] = useState('')
  const [pasteChannel, setPasteChannel] = useState('')
  const [pasteType, setPasteType] = useState('recorded')
  const [plannerMsg, setPlannerMsg] = useState('')

  const ytApiKey = import.meta.env.VITE_YOUTUBE_API_KEY

  const lecturesForDate = useMemo(() => {
    return lectures.filter((l) => l.lecture_date === selectedDate)
  }, [lectures, selectedDate])

  async function fetchVideos({ query = '', channelId = null, filter = eventFilter }) {
    if (!ytApiKey) {
      setPlannerMsg('Add VITE_YOUTUBE_API_KEY in .env to enable live search, or paste any YouTube URL below.')
      return
    }
    setSearching(true)
    setPlannerMsg('')
    try {
      const params = new URLSearchParams({
        part: 'snippet',
        type: 'video',
        maxResults: '12',
        key: ytApiKey,
      })

      if (channelId) {
        params.set('channelId', channelId)
        params.set('order', 'date')
      } else if (query.trim()) {
        params.set('q', query.trim())
      } else {
        setSearching(false)
        return
      }

      if (filter === 'live') params.set('eventType', 'live')
      else if (filter === 'upcoming') params.set('eventType', 'upcoming')
      else if (filter === 'completed') params.set('eventType', 'completed')

      const res = await fetch(`https://www.googleapis.com/youtube/v3/search?${params.toString()}`)
      const data = await res.json()
      if (!res.ok) throw new Error(data?.error?.message || 'YouTube search failed')

      const videos = (data.items || []).filter((i) => i.id?.videoId).map(mapVideoItem)
      setSearchResults(videos)
      if (videos.length === 0) {
        setPlannerMsg(`No ${filter === 'all' ? '' : filter + ' '}videos found right now.`)
      }

      // Also fetch matching teacher channels when doing a keyword search (not inside a channel)
      if (!channelId && query.trim() && filter === 'all') {
        const chParams = new URLSearchParams({
          part: 'snippet',
          type: 'channel',
          maxResults: '4',
          q: query.trim(),
          key: ytApiKey,
        })
        const chRes = await fetch(`https://www.googleapis.com/youtube/v3/search?${chParams.toString()}`)
        const chData = await chRes.json()
        if (chRes.ok) {
          setChannelResults(
            (chData.items || []).map((c) => ({
              channel_id: c.id.channelId,
              channel_name: c.snippet.channelTitle,
              thumbnail_url: c.snippet.thumbnails?.default?.url || '',
            }))
          )
        }
      } else if (channelId) {
        setChannelResults([])
      }
    } catch (err) {
      setPlannerMsg(err.message)
    } finally {
      setSearching(false)
    }
  }

  function runYouTubeSearch(e) {
    e.preventDefault()
    setActiveChannel(null)
    fetchVideos({ query: searchQuery, channelId: null, filter: eventFilter })
  }

  function openChannel(channel) {
    setActiveChannel(channel)
    setEventFilter('all')
    fetchVideos({ channelId: channel.channel_id, filter: 'all' })
  }

  function changeFilter(nextFilter) {
    setEventFilter(nextFilter)
    if (activeChannel) {
      fetchVideos({ channelId: activeChannel.channel_id, filter: nextFilter })
    } else if (searchQuery.trim()) {
      fetchVideos({ query: searchQuery, channelId: null, filter: nextFilter })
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
    const vid = extractYouTubeId(pasteUrl)
    if (!vid) {
      setPlannerMsg('Please paste a valid YouTube video/live URL (e.g., https://youtu.be/...).')
      return
    }
    const { error } = await supabase.from('lectures').upsert(
      {
        lecture_date: today,
        youtube_video_id: vid,
        title: pasteTitle.trim() || `YouTube Class (${vid})`,
        channel_name: pasteChannel.trim() || 'YouTube Creator',
        thumbnail_url: `https://i.ytimg.com/vi/${vid}/mqdefault.jpg`,
        video_type: pasteType,
      },
      { onConflict: 'user_id,lecture_date,youtube_video_id' }
    )
    if (!error) {
      setPasteUrl('')
      setPasteTitle('')
      setPasteChannel('')
      setSelectedDate(today)
      setPlannerMsg('Added to today’s Lectures!')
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

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h2 className="text-2xl font-bold text-slate-900">Lectures &amp; YouTube Planner</h2>
          <p className="text-sm text-slate-500">
            Zero home-feed recommendations. Search teachers, open their channels, pick Live/Upcoming/Recorded classes.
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

      {/* Distraction-free YouTube Planner Drawer */}
      {plannerOpen && (
        <div className="card p-5 space-y-4 border-emerald-300 bg-emerald-50/30">
          <div>
            <h3 className="font-semibold text-slate-900 text-sm">YouTube Planner — Search, Channels &amp; Live/Upcoming</h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Click any teacher’s channel or name to view only their classes (including Live &amp; Upcoming streams).
            </p>
          </div>

          <form onSubmit={runYouTubeSearch} className="flex gap-2">
            <input
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search teacher or topic (e.g., Aditya Ranjan Maths)"
              className="flex-1 rounded-xl border border-slate-300 px-3.5 py-2 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
            />
            <button
              type="submit"
              disabled={searching}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-slate-900 text-white text-sm font-semibold"
            >
              <Search className="w-4 h-4" /> {searching ? 'Searching...' : 'Search'}
            </button>
          </form>

          {/* Active Channel Banner */}
          {activeChannel && (
            <div className="flex items-center justify-between bg-white border border-emerald-200 rounded-xl px-3.5 py-2 text-xs">
              <div className="font-semibold text-slate-800">
                Channel: <span className="text-emerald-700">{activeChannel.channel_name}</span>
              </div>
              <button
                type="button"
                onClick={() => {
                  setActiveChannel(null)
                  if (searchQuery.trim()) fetchVideos({ query: searchQuery, channelId: null, filter: 'all' })
                }}
                className="inline-flex items-center gap-1 text-indigo-600 font-semibold hover:underline"
              >
                <ArrowLeft className="w-3.5 h-3.5" /> Back to Search
              </button>
            </div>
          )}

          {/* Filter Chips: All / Live / Upcoming / Past Live */}
          <div className="flex flex-wrap items-center gap-2">
            {[
              { id: 'all', label: 'All Videos' },
              { id: 'live', label: 'Live Now' },
              { id: 'upcoming', label: 'Upcoming' },
              { id: 'completed', label: 'Past Live' },
            ].map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => changeFilter(f.id)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold border transition ${
                  eventFilter === f.id
                    ? 'bg-emerald-600 text-white border-emerald-600'
                    : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                }`}
              >
                {f.id === 'live' && <Radio className="w-3 h-3" />}
                {f.label}
              </button>
            ))}
          </div>

          {/* Matching Channels Row */}
          {channelResults.length > 0 && !activeChannel && (
            <div className="space-y-2">
              <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">Channels</div>
              <div className="flex flex-wrap gap-2">
                {channelResults.map((ch) => (
                  <button
                    key={ch.channel_id}
                    type="button"
                    onClick={() => openChannel(ch)}
                    className="inline-flex items-center gap-2 bg-white border border-slate-200 hover:border-emerald-400 rounded-full pl-1.5 pr-3 py-1 text-xs font-semibold text-slate-800 transition"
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

          {/* Video Results */}
          {searchResults.length > 0 && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 max-h-96 overflow-y-auto pr-1">
              {searchResults.map((v) => {
                const ticked = Boolean(selectedMap[v.youtube_video_id])
                return (
                  <div key={v.youtube_video_id} className="bg-white border border-slate-200 rounded-xl p-2.5 flex gap-3 items-center">
                    <div className="relative shrink-0">
                      <img src={v.thumbnail_url} alt={v.title} className="w-24 h-14 object-cover rounded-lg" />
                      {v.video_type !== 'recorded' && (
                        <span
                          className={`absolute bottom-1 left-1 text-[9px] font-bold uppercase px-1.5 py-0.5 rounded text-white ${
                            v.video_type === 'live' ? 'bg-rose-600' : 'bg-amber-600'
                          }`}
                        >
                          {v.video_type}
                        </span>
                      )}
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="text-xs font-semibold text-slate-900 line-clamp-2">{v.title}</p>
                      <button
                        type="button"
                        onClick={() => openChannel({ channel_id: v.channel_id, channel_name: v.channel_name })}
                        className="text-[11px] text-indigo-600 hover:underline truncate mt-0.5 block"
                        title="Open this channel inside Pacific"
                      >
                        {v.channel_name} →
                      </button>
                    </div>
                    <button
                      onClick={() => toggleTickAndAdd(v)}
                      title={ticked ? 'Added to today’s Lectures' : 'Tick to add'}
                      className={`p-2 rounded-lg transition shrink-0 ${ticked ? 'text-emerald-600 bg-emerald-50' : 'text-slate-400 hover:text-emerald-600 hover:bg-slate-50'}`}
                    >
                      {ticked ? <CheckSquare className="w-5 h-5" /> : <Square className="w-5 h-5" />}
                    </button>
                  </div>
                )
              })}
            </div>
          )}

          {/* Paste URL Fallback */}
          <div className="border-t border-emerald-200/70 pt-4">
            <h4 className="text-xs font-semibold text-slate-700 mb-2">Or Paste Any YouTube Class URL</h4>
            <form onSubmit={handlePasteAdd} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2">
              <input
                required
                value={pasteUrl}
                onChange={(e) => setPasteUrl(e.target.value)}
                placeholder="YouTube URL"
                className="lg:col-span-2 rounded-xl border border-slate-300 px-3 py-2 text-xs bg-white"
              />
              <input
                value={pasteTitle}
                onChange={(e) => setPasteTitle(e.target.value)}
                placeholder="Class title"
                className="rounded-xl border border-slate-300 px-3 py-2 text-xs bg-white"
              />
              <select
                value={pasteType}
                onChange={(e) => setPasteType(e.target.value)}
                className="rounded-xl border border-slate-300 px-3 py-2 text-xs bg-white"
              >
                <option value="recorded">Recorded</option>
                <option value="live">Live</option>
                <option value="upcoming">Upcoming</option>
              </select>
              <button type="submit" className="rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold py-2 px-3">
                Add to Today
              </button>
            </form>
            <input
              value={pasteChannel}
              onChange={(e) => setPasteChannel(e.target.value)}
              placeholder="Creator / Channel name (for attribution, optional)"
              className="mt-2 w-full sm:w-80 rounded-xl border border-slate-300 px-3 py-1.5 text-xs bg-white"
            />
          </div>

          {plannerMsg && <p className="text-xs font-medium text-emerald-800">{plannerMsg}</p>}
        </div>
      )}

      {/* Embedded Distraction-Free Player */}
      {playingLecture && (
        <div className="card overflow-hidden bg-slate-950 text-white border-slate-800">
          <div className="flex items-center justify-between px-4 py-3 border-b border-slate-800">
            <div className="min-w-0">
              <div className="text-sm font-semibold truncate">{playingLecture.title}</div>
              <div className="text-xs text-slate-400">
                Credit: {playingLecture.channel_name} ·{' '}
                <a
                  href={`https://www.youtube.com/watch?v=${playingLecture.youtube_video_id}`}
                  target="_blank"
                  rel="noreferrer"
                  className="text-emerald-400 hover:underline inline-flex items-center gap-1"
                >
                  Open on YouTube <ExternalLink className="w-3 h-3" />
                </a>
              </div>
            </div>
            <button onClick={() => setPlayingLecture(null)} className="p-1.5 rounded-lg hover:bg-slate-800 text-slate-300">
              <X className="w-5 h-5" />
            </button>
          </div>
          <div className="aspect-video w-full">
            <iframe
              className="w-full h-full"
              src={`https://www.youtube.com/embed/${playingLecture.youtube_video_id}?rel=0&origin=${encodeURIComponent(window.location.origin)}`}
              title={playingLecture.title}
              referrerPolicy="strict-origin-when-cross-origin"
              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
              allowFullScreen
            />
          </div>
        </div>
      )}

      {/* Date Filter Bar */}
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
        <span className="text-xs text-slate-500">
          {lecturesForDate.length} video{lecturesForDate.length === 1 ? '' : 's'} saved on {selectedDate}
        </span>
      </div>

      {/* Only Manually Added Videos Shown */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
        {lecturesForDate.map((lec) => (
          <div key={lec.id} className="card overflow-hidden flex flex-col">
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