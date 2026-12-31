// /api/youtube.js — Server-side YouTube Data API v3 proxy with Supabase cache
// Keeps YOUTUBE_API_KEY private on the server & slashes quota usage for all students.
//
// Supported query params:
//   ?endpoint=search|channels|playlists|playlistItems|videos
//   &... (only allowlisted YouTube Data API params are forwarded)
//
// Vercel Env Vars required:
//   YOUTUBE_API_KEY (fallback: VITE_YOUTUBE_API_KEY)
//   SUPABASE_URL (fallback: VITE_SUPABASE_URL)
//   SUPABASE_SERVICE_ROLE_KEY (supports both sb_secret_... and legacy JWT)

const ALLOWED_ENDPOINTS = new Set([
  'search',
  'channels',
  'playlists',
  'playlistItems',
  'videos',
])

const ALLOWED_PARAMS = new Set([
  'part',
  'q',
  'type',
  'channelId',
  'playlistId',
  'id',
  'forHandle',
  'forUsername',
  'eventType',
  'order',
  'maxResults',
  'pageToken',
  'regionCode',
  'relevanceLanguage',
  'videoEmbeddable',
  'safeSearch',
  'fields',
])

function getCacheTtlMinutes(endpoint, params) {
  if (endpoint === 'videos') return 10 // live/upcoming status changes quickly
  if (endpoint === 'search' && (params.eventType === 'live' || params.eventType === 'upcoming')) {
    return 10
  }
  if (endpoint === 'channels' || endpoint === 'playlists') return 60 * 6 // 6 hours
  return 30 // search / playlistItems
}

function buildSupabaseHeaders(serviceKey) {
  const headers = {
    apikey: serviceKey,
    'Content-Type': 'application/json',
  }
  // Support both newer sb_secret_... keys and legacy JWT service_role keys
  if (serviceKey && !serviceKey.startsWith('sb_secret_')) {
    headers.Authorization = `Bearer ${serviceKey}`
  }
  return headers
}

export default async function handler(req, res) {
  res.setHeader('Content-Type', 'application/json; charset=utf-8')
  res.setHeader('Cache-Control', 's-maxage=300, stale-while-revalidate=600')

  if (req.method !== 'GET') {
    return res.status(405).json({ error: 'Method not allowed' })
  }

  const endpoint = String(req.query.endpoint || '').trim()
  if (!ALLOWED_ENDPOINTS.has(endpoint)) {
    return res.status(400).json({
      error: `Invalid endpoint. Allowed: ${Array.from(ALLOWED_ENDPOINTS).join(', ')}`,
    })
  }

  const ytKey = process.env.YOUTUBE_API_KEY || process.env.VITE_YOUTUBE_API_KEY
  if (!ytKey) {
    return res.status(500).json({ error: 'Server missing YOUTUBE_API_KEY env var' })
  }

  // Filter & normalize query params for deterministic cache key
  const entries = []
  for (const [key, rawVal] of Object.entries(req.query || {})) {
    if (key === 'endpoint' || !ALLOWED_PARAMS.has(key)) continue
    const val = Array.isArray(rawVal) ? rawVal[0] : rawVal
    if (val === undefined || val === null || val === '') continue
    entries.push([key, String(val)])
  }
  entries.sort((a, b) => a[0].localeCompare(b[0]))

  const paramsObj = Object.fromEntries(entries)
  const ytSearchParams = new URLSearchParams(paramsObj)
  const cacheKey = `${endpoint}:${ytSearchParams.toString()}`

  const sbUrl = (process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || '').replace(/\/$/, '')
  const sbKey = process.env.SUPABASE_SERVICE_ROLE_KEY || ''

  // 1. Check Supabase cache first
  if (sbUrl && sbKey) {
    try {
      const checkUrl = `${sbUrl}/rest/v1/youtube_cache?cache_key=eq.${encodeURIComponent(cacheKey)}&select=payload,expires_at&limit=1`
      const cacheRes = await fetch(checkUrl, {
        headers: buildSupabaseHeaders(sbKey),
      })
      if (cacheRes.ok) {
        const rows = await cacheRes.json()
        const hit = Array.isArray(rows) ? rows[0] : null
        if (hit && hit.expires_at && new Date(hit.expires_at).getTime() > Date.now()) {
          return res.status(200).json({
            ...hit.payload,
            _cached: true,
          })
        }
      }
    } catch {
      // Cache read failure shouldn't block live YouTube lookup
    }
  }

  // 2. Call YouTube Data API v3 directly from server
  ytSearchParams.set('key', ytKey)
  const ytUrl = `https://www.googleapis.com/youtube/v3/${endpoint}?${ytSearchParams.toString()}`

  let ytData
  try {
    const ytRes = await fetch(ytUrl)
    ytData = await ytRes.json()
    if (!ytRes.ok) {
      return res.status(ytRes.status).json({
        error: ytData?.error?.message || `YouTube API error (${ytRes.status})`,
        details: ytData?.error?.errors?.[0]?.reason || null,
      })
    }
  } catch (err) {
    return res.status(502).json({
      error: `Failed to reach YouTube API: ${err?.message || 'Unknown error'}`,
    })
  }

  // 3. Upsert into Supabase cache (best-effort)
  if (sbUrl && sbKey) {
    try {
      const ttlMins = getCacheTtlMinutes(endpoint, paramsObj)
      const expiresAt = new Date(Date.now() + ttlMins * 60 * 1000).toISOString()
      await fetch(`${sbUrl}/rest/v1/youtube_cache`, {
        method: 'POST',
        headers: {
          ...buildSupabaseHeaders(sbKey),
          Prefer: 'resolution=merge-duplicates,return=minimal',
        },
        body: JSON.stringify({
          cache_key: cacheKey,
          payload: ytData,
          expires_at: expiresAt,
        }),
      })
    } catch {
      // Ignore cache write errors
    }
  }

  return res.status(200).json({
    ...ytData,
    _cached: false,
  })
}
