export default async function handler(req, res) {
  const supabaseUrl = process.env.SUPABASE_URL
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY
  if (!supabaseUrl || !serviceKey) {
    return res.status(503).json({ error: 'Missing SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY' })
  }

  // Compute today's date in IST (UTC+5:30)
  const istNow = new Date(Date.now() + 5.5 * 3600 * 1000)
  const date = istNow.toISOString().slice(0, 10)
  const proto = req.headers['x-forwarded-proto'] || 'https'
  const host = req.headers['x-forwarded-host'] || req.headers.host
  const baseUrl = `${proto}://${host}`

  try {
    const [mrRes, egdRes] = await Promise.all([
      fetch(`${baseUrl}/api/daily-drill?date=${date}&section=mr&fresh=1`),
      fetch(`${baseUrl}/api/daily-drill?date=${date}&section=egd&fresh=1`),
    ])
    const mrData = await mrRes.json()
    const egdData = await egdRes.json()
    if (!mrRes.ok || !egdRes.ok) {
      return res.status(502).json({ error: 'Failed generating drill halves', mrOk: mrRes.ok, egdOk: egdRes.ok })
    }

    const payload = {
      date,
      isRcDay: Boolean(egdData.isRcDay),
      sourceLabel: 'Daily Auto-Generated (Ready Instant)',
      readingPassage: egdData.readingPassage || null,
      questions: [...(mrData.questions || []), ...(egdData.questions || [])],
      destPassage: egdData.destPassage || null,
    }

    const saveRes = await fetch(`${supabaseUrl}/rest/v1/daily_drills`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        apikey: serviceKey,
        Authorization: `Bearer ${serviceKey}`,
        Prefer: 'resolution=merge-duplicates',
      },
      body: JSON.stringify({
        drill_date: date,
        payload,
        source_label: payload.sourceLabel,
      }),
    })

    if (!saveRes.ok) {
      const errText = await saveRes.text()
      return res.status(502).json({ error: 'Supabase save failed', details: errText })
    }

    return res.status(200).json({ ok: true, date, totalQuestions: payload.questions.length })
  } catch (err) {
    return res.status(500).json({ error: err.message })
  }
}
