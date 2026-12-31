// Vercel Serverless Function for Pacific Daily Drill v2 & DEST Passage
// Uses gemini-3.8-flash server-side (GEMINI_API_KEY stays hidden on Vercel).
// Endpoint: GET /api/daily-drill?date=YYYY-MM-DD[&fresh=1]

export default async function handler(req, res) {
  const apiKey = process.env.GEMINI_API_KEY
  const date = (req.query?.date || new Date().toISOString().slice(0, 10)).toString()
  const isFresh = req.query?.fresh === '1'

  if (!apiKey) {
    return res.status(503).json({
      error: 'GEMINI_API_KEY not configured on server. Using built-in fallback bank.',
    })
  }

  // Alternate RC days automatically by day of month (odd = RC day, even = Non-RC day)
  const dayNum = parseInt(date.split('-')[2] || '1', 10)
  const isRcDay = isFresh ? Math.random() > 0.5 : dayNum % 2 === 1

  const englishRule = isRcDay
    ? `ENGLISH (EXACTLY 6 questions — RC DAY):
  - Include a "readingPassage" object: { "title": "...", "text": "160-210 word formal SSC-level English passage" }.
  - Question 1: 1 Spotting Errors question (with parts labeled clearly).
  - Questions 2 to 6: EXACTLY 5 Reading Comprehension questions directly based on "readingPassage".`
    : `ENGLISH (EXACTLY 6 questions — GRAMMAR & VOCAB DAY):
  - Set "readingPassage": null.
  - 6 mixed questions from Parts of Speech, Spotting Errors, Sentence Improvement, Synonyms, Antonyms, Idioms & Phrases, and One-Word Substitution.`

  const nonceNote = isFresh ? `Generate a brand-new unique variant (seed ${Date.now()}).` : ''

  const prompt = `You are an expert SSC exam paper setter. Generate a Daily Drill for date ${date}. ${nonceNote}
Return STRICT valid JSON (no markdown fences, no trailing commas) with this exact structure:
{
  "date": "${date}",
  "isRcDay": ${isRcDay},
  "sourceLabel": "Gemini 3.8 Flash (SSC Pattern v2)",
  "readingPassage": ${isRcDay ? '{"title": "...", "text": "..."}' : 'null'},
  "questions": [
    {
      "id": "q1",
      "subject": "Maths",
      "subType": "Arithmetic",
      "chapter": "Percentage",
      "question": "Question text. Use LaTeX inside $...$ for ALL fractions, powers, roots, trig, and algebra e.g. $\\\\frac{3}{4}$, $\\\\sin^2\\\\theta + \\\\cos^2\\\\theta$, $\\\\sqrt{x^2+y^2}$.",
      "svgDiagram": null,
      "options": ["Option A with $...$ if math", "Option B", "Option C", "Option D"],
      "answerIndex": 0,
      "explanation": "Step-by-step explanation using $...$ math formatting.",
      "source": "SSC CGL/CHSL Official Syllabus Pattern"
    }
  ],
  "destPassage": {
    "title": "...",
    "source": "SSC DEST Practice Passage",
    "text": "A clean 120-150 word formal English paragraph suitable for SSC typing test practice."
  }
}

EXACT QUESTION COUNTS (total EXACTLY 20 questions in "questions" array):
1. MATHS (EXACTLY 4 questions):
   - 2 with "subType": "Arithmetic" (Percentage, Profit & Loss, Ratio, SI/CI, Time & Work, TSD, Average, etc.)
   - 2 with "subType": "Advance" (Geometry, Mensuration, Trigonometry, Height & Distance, Algebra, Number System, Coordinate Geometry, etc.)
   - Format ALL decimals, fractions ($\\\\frac{a}{b}$), roots ($\\\\sqrt{x}$), powers ($x^2$), trigonometric ratios ($\\\\sin\\\\theta$, $\\\\cos\\\\theta$, $\\\\tan\\\\theta$) using proper LaTeX inside $...$.
2. REASONING (EXACTLY 5 questions):
   - Mix Verbal, Logical, and Non-Verbal chapters (Series, Coding-Decoding, Blood Relations, Direction, Syllogism, Venn Diagram, Mirror Image, Dice, Counting Figures, etc.).
3. ${englishRule}
4. GK & GS (EXACTLY 5 questions):
   - EXACTLY 1 question from EACH of these 5 chapters:
     1) "Polity"
     2) "History"
     3) "Geography"
     4) "Economics"
     5) "Current Affairs"

DIAGRAM RULE (for Maths Advance & Reasoning):
- Whenever a question involves a visual figure (Geometry triangle/circle/angle, Height & Distance, Venn Diagram, Direction path, Dice, Mirror Image, Counting Figures), include a clean, self-contained inline SVG string in "svgDiagram" with viewBox="0 0 320 200", white background, crisp dark lines (#0f172a), clear readable labels matching the exact numbers in the question. Otherwise set "svgDiagram": null.
- Keep "svgDiagram" free of scripts or external links.`

  try {
    const response = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-3.8-flash:generateContent?key=${apiKey}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ parts: [{ text: prompt }] }],
          generationConfig: {
            temperature: isFresh ? 0.9 : 0.7,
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
    if (isFresh) {
      res.setHeader('Cache-Control', 'no-store')
    } else {
      res.setHeader('Cache-Control', 's-maxage=86400, stale-while-revalidate')
    }
    return res.status(200).json(parsed)
  } catch (err) {
    return res.status(500).json({ error: 'Server error generating daily drill', details: err.message })
  }
}