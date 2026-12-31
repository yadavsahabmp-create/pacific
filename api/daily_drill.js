// Vercel Serverless Function for Pacific Daily Drill v2 & DEST Passage
// Split into 2 fast parallel calls (section=mr & section=egd) so 20 questions load in ~4-5s with zero timeouts.
// Endpoint: GET /api/daily-drill?date=YYYY-MM-DD&section=mr|egd[&fresh=1]

export const config = {
  maxDuration: 60,
}

function buildPrompt({ section, date, isRcDay, nonceNote }) {
  if (section === 'mr') {
    return `You are an expert SSC exam paper setter. Generate Maths & Reasoning questions for date ${date}. ${nonceNote}
Return STRICT valid JSON (no markdown fences, no trailing commas):
{
  "questions": [
    {
      "id": "m1",
      "subject": "Maths",
      "subType": "Arithmetic",
      "chapter": "Percentage",
      "question": "Question text using LaTeX inside $...$ for ALL fractions, roots, powers, trig, algebra e.g. $\\\\frac{3}{4}$, $\\\\sin^2\\\\theta + \\\\cos^2\\\\theta$, $\\\\sqrt{x}$.",
      "svgDiagram": null,
      "options": ["Option A", "Option B", "Option C", "Option D"],
      "answerIndex": 0,
      "explanation": "Concise step-by-step solution using $...$ math formatting.",
      "source": "SSC CGL/CHSL Official Syllabus Pattern"
    }
  ]
}
EXACT COUNTS (9 questions total):
1. MATHS (4 questions): 2 "Arithmetic", 2 "Advance" (Geometry/Mensuration/Trig/Algebra/Number System). Escape all LaTeX backslashes properly in JSON (\\\\frac, \\\\sqrt, \\\\sin, \\\\cos, \\\\theta).
2. REASONING (5 questions): mix Verbal, Logical & Non-Verbal chapters.
DIAGRAM RULE: For 1-2 Geometry/Venn/Direction/Mirror/Dice/Counting Figure questions, put a clean self-contained <svg viewBox="0 0 320 200">...</svg> string in "svgDiagram" (white bg, crisp dark lines, exact matching labels). Otherwise null. Keep explanations short (1-2 sentences).`
  }

  const englishRule = isRcDay
    ? `ENGLISH (6 questions — RC DAY):
- Include "readingPassage": { "title": "...", "text": "140-180 word formal SSC-level English passage" }.
- 1 Spotting Errors question + EXACTLY 5 Reading Comprehension questions based directly on "readingPassage".`
    : `ENGLISH (6 questions — GRAMMAR & VOCAB DAY):
- Set "readingPassage": null.
- 6 mixed questions covering Parts of Speech, Spotting Errors, Sentence Improvement, Synonyms, Antonyms, Idioms & Phrases, One-Word Substitution.`

  return `You are an expert SSC exam paper setter. Generate English, GK/GS & DEST typing passage for date ${date}. ${nonceNote}
Return STRICT valid JSON (no markdown fences, no trailing commas):
{
  "isRcDay": ${isRcDay},
  "readingPassage": ${isRcDay ? '{"title": "...", "text": "..."}' : 'null'},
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
      "explanation": "Concise 1-sentence explanation.",
      "source": "SSC CGL/CHSL Official Syllabus Pattern"
    }
  ],
  "destPassage": {
    "title": "...",
    "source": "SSC DEST Practice Passage",
    "text": "A clean 110-140 word formal English paragraph suitable for SSC typing test practice."
  }
}
EXACT COUNTS (11 questions total):
1. ${englishRule}
2. GK & GS (5 questions): 1 "Polity", 1 "History", 1 "Geography", 1 "Economics", 1 "Current Affairs".`
}

export default async function handler(req, res) {
  const apiKey = process.env.GEMINI_API_KEY
  const date = (req.query?.date || new Date().toISOString().slice(0, 10)).toString()
  const isFresh = req.query?.fresh === '1'
  const section = (req.query?.section || 'mr').toString()

  if (!apiKey) {
    return res.status(503).json({
      error: 'GEMINI_API_KEY not configured on server. Using built-in fallback bank.',
    })
  }

  const dayNum = parseInt(date.split('-')[2] || '1', 10)
  const isRcDay = isFresh ? dayNum % 2 === 0 : dayNum % 2 === 1
  const nonceNote = isFresh ? `Generate a brand-new unique set (seed ${Date.now()}).` : ''
  const prompt = buildPrompt({ section, date, isRcDay, nonceNote })

  try {
    const response = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-3.8-flash:generateContent?key=${apiKey}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ parts: [{ text: prompt }] }],
          generationConfig: {
            temperature: isFresh ? 0.85 : 0.65,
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

    // Safely strip accidental markdown fences if present
    const cleaned = raw.replace(/^```json\s*/i, '').replace(/```$/i, '').trim()
    const parsed = JSON.parse(cleaned)

    if (isFresh) {
      res.setHeader('Cache-Control', 'no-store')
    } else {
      res.setHeader('Cache-Control', 's-maxage=86400, stale-while-revalidate')
    }
    return res.status(200).json({ ...parsed, date, sourceLabel: 'Gemini 3.8 Flash (SSC Pattern v2)' })
  } catch (err) {
    return res.status(500).json({ error: 'Server error generating daily drill', details: err.message })
  }
}