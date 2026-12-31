function buildPrompt({ section, date, isRcDay, nonceNote }) {
  if (section === 'mr') {
    return `Generate SSC Maths & Reasoning JSON for ${date}. ${nonceNote}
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
      "svgDiagrams": null,
      "optionSvgs": null,
      "options": ["A", "B", "C", "D"],
      "answerIndex": 0,
      "explanation": "Concise basic solution with $...$.",
      "basicSolution": "Clean step-by-step concept method (2-3 yr SSC aspirant level) with $...$.",
      "examMethod": "Fast SSC shortcut/approach (ratio, digital sum, triplet, option elimination, 100-50 syllogism, dice/mirror trick, etc. — Aditya Ranjan / Gagan Pratap / Gopika Ma'am / Garima Gautam Ma'am / Vikramjeet Sir style).",
      "solutionSvg": null,
      "source": "SSC CGL/CHSL Official Syllabus Pattern"
    }
  ]
}
EXACTLY 9 questions:
- 4 Maths: 2 "Arithmetic", 2 "Advance" (Geometry/Mensuration/Trig/Algebra/Number System). Escape LaTeX backslashes in JSON.
- 5 Reasoning: mixed Verbal, Logical & Non-Verbal.
SVG & FORMATTING RULES (STRICT):
- Use clean JSON newlines for Syllogism/Statement-Conclusion (never double-escape as literal backslash-n).
- For Geometry/Mensuration/Venn questions include inline <svg viewBox="0 0 360 240">...</svg> in "svgDiagram": white background, dark #1e293b strokes (stroke-width="2"), font-size="14" bold labels placed at least 18px AWAY from lines/edges/curves, centered strictly inside their exact region (never overlapping strokes), and 100% synced with question numbers.
- For multi-image Reasoning questions (Dice 2-3 views, Paper Folding, Mirror/Water Image) provide an array of crisp inline SVGs in "svgDiagrams".
- When a Non-Verbal Reasoning question uses 4 figure options (A/B/C/D), provide 4 matching inline SVGs in "optionSvgs" (each viewBox="0 0 140 120") and keep text labels in "options" like ["Fig A","Fig B","Fig C","Fig D"].
- Optionally include "solutionSvg" when a diagram clarifies the solution (e.g. auxiliary line, Venn overlap, unfolded dice).`
  }

  const englishRule = isRcDay
    ? `ENGLISH (6 questions, RC DAY): Include "readingPassage": {"title":"...","text":"130-160 word SSC English passage"}. 1 Spotting Errors + 5 RC questions from that passage.`
    : `ENGLISH (6 questions, NON-RC DAY): Set "readingPassage": null. 6 mixed questions (Parts of Speech, Spotting Errors, Synonyms, Antonyms, Idioms, OWS).`

  return `Generate SSC English, GK/GS & DEST JSON for ${date}. ${nonceNote}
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
      "basicSolution": "Clear grammar/context/factual reasoning.",
      "examMethod": "Fast elimination/root-word/keyword exam trick.",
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
}

export default async function handler(req, res) {
  const apiKey = process.env.GEMINI_API_KEY
  const date = (req.query?.date || new Date().toISOString().slice(0, 10)).toString()
  const isFresh = req.query?.fresh === '1'
  const section = (req.query?.section || 'mr').toString()

  if (!apiKey) {
    return res.status(503).json({ error: 'GEMINI_API_KEY missing on Vercel' })
  }

  const dayNum = parseInt(date.split('-')[2] || '1', 10)
  const isRcDay = isFresh ? dayNum % 2 === 0 : dayNum % 2 === 1
  const nonceNote = isFresh ? `Seed: ${Date.now()}.` : ''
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
      return res.status(502).json({ error: 'Gemini API failed', details: errText })
    }

    const data = await response.json()
    const raw = data?.candidates?.[0]?.content?.parts?.[0]?.text
    if (!raw) return res.status(502).json({ error: 'Empty Gemini response' })

    const cleaned = raw.replace(/^```json\s*/i, '').replace(/```$/i, '').trim()
    const parsed = JSON.parse(cleaned)
    res.setHeader('Cache-Control', isFresh ? 'no-store' : 's-maxage=86400, stale-while-revalidate')
    return res.status(200).json({ ...parsed, date, sourceLabel: 'Gemini 3.8 Flash (SSC Pattern v2)' })
  } catch (err) {
    return res.status(500).json({ error: err.message })
  }
}
