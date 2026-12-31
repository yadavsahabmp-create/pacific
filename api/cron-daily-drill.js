async function callGemini(apiKey, prompt) {
  const response = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/gemini-3.8-flash:generateContent?key=${apiKey}`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [{ parts: [{ text: prompt }] }],
        generationConfig: {
          temperature: 0.7,
          responseMimeType: 'application/json',
        },
      }),
    }
  )
  if (!response.ok) {
    const errText = await response.text()
    throw new Error(`Gemini ${response.status}: ${errText.slice(0, 200)}`)
  }
  const data = await response.json()
  const raw = data?.candidates?.[0]?.content?.parts?.[0]?.text
  if (!raw) throw new Error('Empty Gemini response')
  const cleaned = raw.replace(/^```json\s*/i, '').replace(/```$/i, '').trim()
  return JSON.parse(cleaned)
}

export default async function handler(req, res) {
  const cronSecret = process.env.CRON_SECRET
  if (cronSecret) {
    const auth = req.headers.authorization || ''
    if (auth !== `Bearer ${cronSecret}` && req.query.secret !== cronSecret) {
      return res.status(401).json({ error: 'Unauthorized' })
    }
  }

  const apiKey = process.env.GEMINI_API_KEY
  const supabaseUrl = process.env.SUPABASE_URL
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY

  if (!apiKey || !supabaseUrl || !serviceKey) {
    return res.status(503).json({ error: 'Missing GEMINI_API_KEY, SUPABASE_URL, or SUPABASE_SERVICE_ROLE_KEY' })
  }

  const istNow = new Date(Date.now() + 5.5 * 3600 * 1000)
  const date = istNow.toISOString().slice(0, 10)
  const dayNum = parseInt(date.split('-')[2] || '1', 10)
  const isRcDay = dayNum % 2 === 1

  const mrPrompt = `Generate SSC Maths & Reasoning JSON for ${date}.
Return STRICT JSON only (no markdown):
{
  "questions": [
    {
      "id": "m1",
      "subject": "Maths",
      "subType": "Arithmetic",
      "chapter": "Percentage",
      "question": "Use LaTeX inside $...$ for fractions/roots/trig/algebra.",
      "svgDiagram": null,
      "options": ["A", "B", "C", "D"],
      "answerIndex": 0,
      "explanation": "Short 1-2 line solution with $...$.",
      "source": "SSC CGL/CHSL Official Syllabus Pattern"
    }
  ]
}
EXACTLY 9 questions:
- 4 Maths: 2 "Arithmetic", 2 "Advance" (Geometry/Mensuration/Trig/Algebra/Number System). Escape LaTeX backslashes in JSON.
- 5 Reasoning: mixed Verbal, Logical & Non-Verbal.
For 1-2 visual questions include a compact inline <svg viewBox="0 0 320 200">...</svg> in "svgDiagram" (white bg, dark lines, matching labels), otherwise null.`

  const englishRule = isRcDay
    ? `ENGLISH (6 questions, RC DAY): Include "readingPassage": {"title":"...","text":"130-160 word SSC English passage"}. 1 Spotting Errors + 5 RC questions from that passage.`
    : `ENGLISH (6 questions, NON-RC DAY): Set "readingPassage": null. 6 mixed questions (Parts of Speech, Spotting Errors, Synonyms, Antonyms, Idioms, OWS).`

  const egdPrompt = `Generate SSC English, GK/GS & DEST JSON for ${date}.
Return STRICT JSON only (no markdown):
{
  "isRcDay": ${isRcDay},
  "readingPassage": ${isRcDay ? '{"title":"...","text":"..."}' : 'null'},
  "questions": [
    {
      "id": "e1",
      "subject": "English",
      "subType": "Grammar",
      "chapter": "Spotting Errors",
      "question": "...",
      "svgDiagram": null,
      "options": ["A", "B", "C", "D"],
      "answerIndex": 0,
      "explanation": "1-line explanation.",
      "source": "SSC CGL/CHSL Official Syllabus Pattern"
    }
  ],
  "destPassage": {
    "title": "...",
    "source": "SSC DEST Practice Passage",
    "text": "110-135 word formal English typing passage."
  }
}
EXACTLY 11 questions:
- ${englishRule}
- 5 GK & GS: 1 Polity, 1 History, 1 Geography, 1 Economics, 1 Current Affairs.`

  try {
    const [mrData, egdData] = await Promise.all([
      callGemini(apiKey, mrPrompt),
      callGemini(apiKey, egdPrompt),
    ])

    const payload = {
      date,
      isRcDay: Boolean(egdData.isRcDay),
      sourceLabel: 'Daily Auto-Generated (Ready Instant)',
      readingPassage: egdData.readingPassage || null,
      questions: [...(mrData.questions || []), ...(egdData.questions || [])],
      destPassage: egdData.destPassage || null,
    }

    const headers = {
      'Content-Type': 'application/json',
      apikey: serviceKey,
      Prefer: 'resolution=merge-duplicates',
    }
    // Legacy service_role JWT keys also expect Authorization: Bearer; sb_secret_ keys work with apikey alone
    if (serviceKey.startsWith('eyJ')) {
      headers.Authorization = `Bearer ${serviceKey}`
    }

    const saveRes = await fetch(`${supabaseUrl}/rest/v1/daily_drills`, {
      method: 'POST',
      headers,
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
