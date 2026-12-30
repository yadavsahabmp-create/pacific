// Built-in fallback bank used automatically when /api/daily-drill (Gemini API) is not yet configured.
// Rotates deterministically by day so students get a consistent set each date.

const QUESTION_POOL = [
  {
    subject: 'Maths',
    chapter: 'Percentage',
    question: 'If the price of sugar increases by 25%, by what percentage must a household reduce its consumption so that the expenditure remains unchanged?',
    options: ['15%', '20%', '25%', '30%'],
    answerIndex: 1,
    explanation: 'Required reduction = [r / (100 + r)] × 100 = (25 / 125) × 100 = 20%.',
    source: 'SSC CGL Standard PYQ Pattern (Built-in Bank)',
  },
  {
    subject: 'Reasoning',
    chapter: 'Number Series',
    question: 'Find the next number in the series: 3, 7, 15, 31, 63, ?',
    options: ['125', '126', '127', '128'],
    answerIndex: 2,
    explanation: 'Each term follows (previous × 2) + 1: 63 × 2 + 1 = 127.',
    source: 'SSC CHSL Standard PYQ Pattern (Built-in Bank)',
  },
  {
    subject: 'GK & GS',
    chapter: 'Polity',
    question: 'Which Article of the Indian Constitution deals with the Right to Equality before Law?',
    options: ['Article 14', 'Article 19', 'Article 21', 'Article 32'],
    answerIndex: 0,
    explanation: 'Article 14 guarantees equality before the law and equal protection of the laws within the territory of India.',
    source: 'Constitution of India / SSC GK PYQ Pattern (Built-in Bank)',
  },
  {
    subject: 'Current Affairs',
    chapter: 'Current Affairs',
    question: 'Which statutory body in India conducts the Combined Graduate Level (CGL) Examination for Group B and C posts?',
    options: ['UPSC', 'SSC', 'NTA', 'IBPS'],
    answerIndex: 1,
    explanation: 'The Staff Selection Commission (SSC) conducts CGL, CHSL, MTS, CPO, and GD exams.',
    source: 'SSC Official Mandate (Built-in Bank)',
  },
  {
    subject: 'English',
    chapter: 'One-Word Substitution',
    question: 'Choose the best one-word substitution for: "A person who knows and can use several languages."',
    options: ['Linguist', 'Polyglot', 'Pedant', 'Philologist'],
    answerIndex: 1,
    explanation: 'Polyglot means a person who speaks or writes several languages.',
    source: 'SSC Vocabulary PYQ Pattern (Built-in Bank)',
  },
]

const PASSAGE_POOL = [
  {
    title: 'Consistency in Competitive Examinations',
    source: 'Built-in SSC DEST Practice Set',
    text: 'Success in any competitive examination depends far more on steady daily effort than on occasional bursts of intense study. Students who follow a simple schedule every single day build stronger memory, calmer exam temperament, and faster accuracy under pressure. Distractions on mobile phones and video platforms often look small at first, yet they quietly consume hours that belong to revision and mock analysis. By reviewing every wrong question carefully, noting its chapter, and revising it at regular intervals, an aspirant turns weak topics into reliable scoring areas. Consistency transforms an ordinary routine into extraordinary long term selection results.',
  },
  {
    title: 'Role of Mock Test Analysis',
    source: 'Built-in SSC DEST Practice Set',
    text: 'Attempting a mock test is only half of the real preparation process; the genuine improvement begins once the timer stops and the score sheet appears. Every incorrect answer highlights either a concept gap, a careless reading mistake, or poor time management during the paper. Grouping those mistakes by subject and chapter creates a clear map of where future study hours will earn the highest return. Rather than chasing new books every week, disciplined learners revise the same trusted syllabus repeatedly and track their gradual progress over months until accuracy becomes natural.',
  },
]

export function getFallbackDrill(dateStr) {
  const daySeed = Number(dateStr.replace(/-/g, '')) || 1
  const passage = PASSAGE_POOL[daySeed % PASSAGE_POOL.length]
  return {
    date: dateStr,
    sourceLabel: 'Built-in Official-Pattern Bank (Connect GEMINI_API_KEY on Vercel for daily AI refresh)',
    questions: QUESTION_POOL.map((q, i) => ({ ...q, id: `fb-${dateStr}-${i}` })),
    destPassage: passage,
  }
}
