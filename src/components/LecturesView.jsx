import React, { useMemo, useState } from 'react'
import { Plus, Search, CheckSquare, Square, Play, ExternalLink, Trash2, CheckCircle2, X } from 'lucide-react'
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

export default function LecturesView({ lectures, onRefresh }) {
  const today = getTodayISO()
  const [selectedDate, setSelectedDate] = useState(today)
  const [plannerOpen, setPlannerOpen] = useState(false)
  const [playingLecture, setPlayingLecture] = useState(null)

  // YouTube Planner states
  const [searchQuery, setSearchQuery] = useState('')
  const [searchResults, setSearchResults] = useState([])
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

  async function runYouTubeSearch(e) {
    e.preventDefault()
    if (!searchQuery.trim()) return
    if (!ytApiKey) {
      setPlannerMsg('Add VITE_YOUTUBE_API_KEY in .env to enable live search, or paste any YouTube URL below.')
      return
    }
    setSearching(true)
    setPlannerMsg('')
    try {
      const url = `https://www.googleapis.com/youtube/v3/search?part=snippet&type=video&maxResults=10&q=${encodeURIComponent(searchQuery)}&key=${ytApiKey}`
      const res = await fetch(url)
      const data = await res.json()
      if (!res.ok) throw new Error(data?.error?.message || 'YouTube search failed')
      const items = (data.items || []).map((item) => {
        const liveStatus = item.snippet?.liveBroadcastContent
        return {
          youtube_video_id: item.id.videoId,
          title: item.snippet.title,
          channel_name: item.snippet.channelTitle,
          thumbnail_url: item.snippet.thumbnails?.medium?.url || '',
          video_type: liveStatus === 'live' ? 'live' : liveStatus === 'upcoming' ? 'upcoming' : 'recorded',
        }
      })
      setSearchResults(items)
    } catch (err) {
      setPlannerMsg(err.message)
    } finally {
      setSearching(false)
    }
  }

  async function toggleTickAndAdd(video) {
    const isAlreadyTicked = Boolean(selectedMap[video.youtube_video_id])
    if (isAlreadyTicked) return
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
            Zero home-feed recommendations. Watch only the exact classes you manually ticked and added.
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
        <div className="card p-5 space-y-5 border-emerald-300 bg-emerald-50/30">
          <div>
            <h3 className="font-semibold text-slate-900 text-sm">YouTube Planner — Search &amp; Tick to Add</h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Official YouTube API search (with tickbar on every video) or paste any YouTube URL. Full credit stays with YouTube &amp; the creator.
            </p>
          </div>

          <form onSubmit={runYouTubeSearch} className="flex gap-2">
            <input
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search exact class (e.g., SSC CGL Percentage Aditya Ranjan)"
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

          {searchResults.length > 0 && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 max-h-96 overflow-y-auto pr-1">
              {searchResults.map((v) => {
                const ticked = Boolean(selectedMap[v.youtube_video_id])
                return (
                  <div key={v.youtube_video_id} className="bg-white border border-slate-200 rounded-xl p-2.5 flex gap-3 items-center">
                    <img src={v.thumbnail_url} alt={v.title} className="w-24 h-14 object-cover rounded-lg shrink-0" />
                    <div className="flex-1 min-w-0">
                      <p className="text-xs font-semibold text-slate-900 line-clamp-2">{v.title}</p>
                      <p className="text-[11px] text-slate-500 truncate mt-0.5">{v.channel_name} · {v.video_type}</p>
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

          <div className="border-t border-emerald-200/70 pt-4">
            <h4 className="text-xs font-semibold text-slate-700 mb-2">Or Paste Any YouTube Class URL (Works Even Without API Key)</h4>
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
              src={`https://www.youtube-nocookie.com/embed/${playingLecture.youtube_video_id}?rel=0&modestbranding=1`}
              title={playingLecture.title}
              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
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
              <span className="absolute top-2 left-2 text-[10px] font-bold uppercase px-2 py-0.5 rounded bg-black/75 text-white">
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
