
function getTier1Plan(dateStr, isRcDay) {
  const day = new Date(`${dateStr}T00:00:00Z`).getUTCDay();
  if (day === 1) {
    return {
      label: 'Maths Special (25Q · 22m)',
      focusSubject: 'Maths',
      timeMinutes: 22,
      useRc: false,
      mrRule: `EXACTLY 12 Maths questions (SSC CGL Tier-I Quantitative Aptitude, subject: "Maths", ids "m1"-"m12"):
- 6 Arithmetic: Percentage, Ratio & Proportion, Profit/Loss & Discount, SI/CI, Mixture & Alligation, Time & Work / Time-Speed-Distance.
- 6 Calculation/Number Sense: Whole numbers, decimals, fractions, square roots, averages, partnership. Escape LaTeX backslashes in JSON.`,
      egdRule: `EXACTLY 13 Advance Maths questions (SSC CGL Tier-I Quantitative Aptitude, subject: "Maths", ids "m13"-"m25", set "readingPassage": null):
- 4 Algebra & Linear Graphs (identities, surds).
- 5 Geometry & Mensuration (triangles & centres, congruence/similarity, circles/chords/tangents, polygons, prism/cone/cylinder/sphere/pyramid) with crisp inline SVG diagrams.
- 4 Trigonometry & DI (trig ratios, identities, heights & distances, bar/pie/histogram). Escape LaTeX backslashes in JSON.`
    };
  }
  if (day === 2) {
    return {
      label: 'Reasoning Special (25Q · 15m)',
      focusSubject: 'Reasoning',
      timeMinutes: 15,
      useRc: false,
      mrRule: `EXACTLY 12 Reasoning questions (SSC CGL Tier-I General Intelligence & Reasoning, subject: "Reasoning", ids "r1"-"r12"):
- Verbal & Analytical: Semantic/Symbolic/Number Analogy & Classification, Number/Letter Series, Coding-Decoding, Word Building, Numerical/Symbolic Operations, Venn Diagrams, Syllogism/Statement-Conclusion, Critical Thinking.`,
      egdRule: `EXACTLY 13 Reasoning questions (SSC CGL Tier-I General Intelligence & Reasoning, subject: "Reasoning", ids "r13"-"r25", set "readingPassage": null):
- Mixed Non-Verbal & Logical: Figural Analogy/Classification/Series, Space Orientation & Visualization, Punched hole/Paper folding & unfolding, Embedded Figures, Dice/Mirror/Water image (include crisp inline SVG / svgDiagrams / optionSvgs where needed), Date/City/Address matching, Roll-number coding.`
    };
  }
  if (day === 3) {
    return {
      label: 'English Special (25Q · 12m)',
      focusSubject: 'English',
      timeMinutes: 12,
      useRc: true,
      mrRule: `EXACTLY 12 English Grammar & Vocab questions (SSC CGL Tier-I English Comprehension, subject: "English", ids "e1"-"e12"):
- 3 Spotting Errors, 2 Sentence Improvement, 2 Synonyms, 2 Antonyms, 2 Idioms/Phrases, 1 One-Word Substitution.`,
      egdRule: `EXACTLY 13 English Comprehension & Usage questions (SSC CGL Tier-I English Comprehension, subject: "English", ids "e13"-"e25"):
- Include "readingPassage": {"title":"...","text":"150-180 word SSC English passage"}.
- FIRST (ids "e13"-"e20", "isRc": false): 3 Active/Passive or Direct/Indirect, 2 Para-jumble (PQRS), 2 Spelling/Misspelt, 1 Fill in the blank.\n- LAST (ids "e21"-"e25"): EXACTLY 5 RC questions strictly from that passage, each with "isRc": true and "topic": "Reading Comprehension".`
    };
  }
  if (day === 4) {
    return {
      label: 'GK/GA Special (25Q · 8m)',
      focusSubject: 'GK & GS',
      timeMinutes: 8,
      useRc: false,
      mrRule: `EXACTLY 12 General Awareness questions (SSC CGL Tier-I GA, subject: "GK & GS", ids "g1"-"g12"):
- 3 History & Culture (India & neighbours), 3 Polity & Constitution, 3 Geography, 3 Economics & General Policy.`,
      egdRule: `EXACTLY 13 General Awareness questions (SSC CGL Tier-I GA, subject: "GK & GS", ids "g13"-"g25", set "readingPassage": null):
- 4 Physics/Chemistry/Biology (everyday scientific aspect & research), 3 Static GK (books, awards, dances, neighbours), 3 Recent Current Affairs, 3 Economy/Budget/Schemes.`
    };
  }
  return {
    label: 'Mixed Tier-1 Mini Mock (25Q · 15m)',
    focusSubject: 'Mixed',
    timeMinutes: 15,
    useRc: Boolean(isRcDay),
    mrRule: `EXACTLY 12 questions (SSC CGL Tier-I Mixed):
- 6 Maths ("m1"-"m6", subject: "Maths"): 3 Arithmetic (Percent/Ratio/Profit-Loss/Time-Work), 3 Advance (Algebra/Geometry/Mensuration/Trig/DI). Escape LaTeX backslashes in JSON.
- 6 Reasoning ("r1"-"r6", subject: "Reasoning"): mixed Verbal, Logical & Non-Verbal.`,
    egdRule: `EXACTLY 13 questions (SSC CGL Tier-I Mixed):
- ${isRcDay ? '7 English (RC DAY): Include "readingPassage": {"title":"...","text":"130-160 word SSC English passage"}. FIRST 2 Error/Vocab ("isRc": false), then LAST 5 RC questions strictly from that passage with "isRc": true and "topic": "Reading Comprehension".' : '7 English (NON-RC DAY): Set "readingPassage": null. Mixed Spotting Errors, Improvement, Synonyms, Antonyms, Idioms, OWS, Voice/Narration.'}
- 6 GK & GS ("g1"-"g6", subject: "GK & GS"): 1 Polity, 1 History, 1 Geography, 1 Economics, 1 Science, 1 Current Affairs.`
  };
}

function buildPrompt({ section, date, isRcDay, nonceNote }) {
  const plan = getTier1Plan(date, isRcDay)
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
${plan.mrRule}
SVG & FORMATTING RULES (STRICT):
- Use clean JSON newlines for Syllogism/Statement-Conclusion (never double-escape as literal backslash-n).
- For Geometry/Mensuration/Venn questions include inline <svg viewBox="0 0 360 240">...</svg> in "svgDiagram": white background, dark #1e293b strokes (stroke-width="2"), font-size="14" bold labels placed at least 18px AWAY from lines/edges/curves, centered strictly inside their exact region (never overlapping strokes), and 100% synced with question numbers.
- For multi-image Reasoning questions (Dice 2-3 views, Paper Folding, Mirror/Water Image) provide an array of crisp inline SVGs in "svgDiagrams".
- When a Non-Verbal Reasoning question uses 4 figure options (A/B/C/D), provide 4 matching inline SVGs in "optionSvgs" (each viewBox="0 0 140 120") and keep text labels in "options" like ["Fig A","Fig B","Fig C","Fig D"].
- Optionally include "solutionSvg" when a diagram clarifies the solution (e.g. auxiliary line, Venn overlap, unfolded dice).`
  }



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
${plan.egdRule}`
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
            maxOutputTokens: 8192,
            responseMimeType: 'application/json',
            responseMimeType: 'application/json',
          },
        }),
      }
    )

    if (!response.ok) {
      const errText = await response.text()
      return res.status(502).json({ error: err?.message || 'Gemini API failed', details: errText })
    }

    const data = await response.json()
    const raw = data?.candidates?.[0]?.content?.parts?.[0]?.text
    if (!raw) return res.status(502).json({ error: 'Empty Gemini response' })

    const cleaned = raw.replace(/^```json\s*/i, '').replace(/```$/i, '').trim()
    const parsed = JSON.parse(cleaned)
    res.setHeader('Cache-Control', isFresh ? 'no-store' : 'no-store')
    return res.status(200).json({ ...parsed, date, sourceLabel: 'Gemini 3.8 Flash (SSC Pattern v2)' })
  } catch (err) {
    return res.status(500).json({ error: err.message })
  }
}
