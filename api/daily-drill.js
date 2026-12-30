// Vercel / Netlify-compatible serverless function for Daily Drill & DEST passage
// Keeps GEMINI_API_KEY strictly on the server (never exposed in browser bundle).
// Endpoint: GET /api/daily-drill?date=YYYY-MM-DD

export default async function handler(req, res) {
  const apiKey = process.env.GEMINI_API_KEY
  const date = (req.query?.date || new Date().toISOString().slice(0, 10)).toString()

  if (!apiKey) {
    return res.status(503).json({
      error: 'GEMINI_API_KEY not configured on server. Using built-in fallback bank.',
    })
  }

  const prompt = `You are an SSC exam question generator. Generate a fresh daily practice set for date ${date} as STRICT valid JSON (no markdown fences) with this exact shape:
{
  "date": "${date}",
  "sourceLabel": "Gemini Daily Generator (SSC Pattern)",
  "questions": [
    {
      "id": "q1",
      "subject": "Maths",
      "chapter": "Percentage",
      "question": "...",
      "options": ["A", "B", "C", "D"],
      "answerIndex": 0,
      "explanation": "...",
      "source": "SSC CGL Pattern / Official Syllabus"
    }
  ],
  "destPassage": {
    "title": "...",
    "source": "SSC DEST Practice Passage",
    "text": "A clean 110-140 word formal English paragraph suitable for SSC typing test practice."
  }
}
Include exactly 5 questions: 1 Maths, 1 Reasoning, 1 GK/GS, 1 Current Affairs, 1 English.`

  try {
    const response = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${apiKey}`,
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
      return res.status(502).json({ error: 'Gemini API request failed', details: errText })
    }

    const data = await response.json()
    const raw = data?.candidates?.[0]?.content?.parts?.[0]?.text
    if (!raw) {
      return res.status(502).json({ error: 'Empty Gemini response' })
    }

    const parsed = JSON.parse(raw)
    res.setHeader('Cache-Control', 's-maxage=86400, stale-while-revalidate')
    return res.status(200).json(parsed)
  } catch (err) {
    return res.status(500).json({ error: 'Server error generating daily drill', details: err.message })
  }
}
