# Pacific — SSC Study Panel v1 (GitHub + Codespaces + Supabase)

A free, distraction-free study panel built for **2–3+ SSC aspirants** in v1, with private per-student data via **Supabase Auth + Row Level Security (RLS)**.

## Features Included in v1
1. **Home Dashboard** — streak, syllabus progress, pending red flags, latest mock, today's lectures.
2. **Automatic Calendar** — runs from today through **31 Dec 2027**, highlighting mock, focus, and lecture days.
3. **Syllabus Tracker** — pre-loaded with all **101 chapters** from your Excel sheet (Maths: 28, Reasoning: 39 renumbered with blank #29 removed, English: 29, GK & GS: 5), up to 2 editable sources per chapter, completed/incomplete toggle.
4. **Mock Log** — auto/manual date, 4 subject marks, auto total. Automatically creates a matching Red Flag box via a Postgres trigger.
5. **Red Flag Section** — upload wrong-question screenshots to Supabase Storage, tag Subject & Chapter from your syllabus dropdowns, filter, and mark revised.
6. **Focus Lock (Consistency Counter)** — presets (`17`, `26`, `43`, `63`, `97`, `123` min) + custom time, optional fullscreen, emergency Pause & Exit, automatic daily streak.
7. **Daily Drill & DEST Typing Simulator** — `/api/daily-drill.js` connects to Gemini API on Vercel (key stays server-side) with a built-in fallback bank so it works immediately. Includes live WPM/accuracy DEST typing simulator.
8. **Lectures + YouTube Planner** — zero home-feed recommendations. Click **ADD Class** to search via YouTube Data API v3 (with tickbar per video) or paste any YouTube URL. Filter history by date (`yesterday`, any past date) and play via `youtube-nocookie.com` with full creator attribution.

## Step-by-Step Setup

### 1. Create Supabase Project (Free)
1. Go to [supabase.com](https://supabase.com) and create a new project.
2. Open **SQL Editor → New Query**, paste the full contents of `supabase/schema.sql`, and click **Run**.
3. Open a second query, paste `supabase/seed_syllabus.sql`, and click **Run**.
4. For easy testing with 2–3 students: go to **Authentication → Providers → Email** and optionally toggle **Confirm email** off so accounts activate immediately.
5. Go to **Project Settings → API** and copy:
   - `Project URL`
   - `anon public` key

### 2. Run Locally
```bash
npm install
cp .env.example .env
# Paste VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY into .env
npm run dev
```

### 3. Push to GitHub & Deploy Free on Vercel
1. Create a new GitHub repository and push this folder.
2. Import the repo in [vercel.com](https://vercel.com).
3. Add Environment Variables in Vercel:
   - `VITE_SUPABASE_URL` (required)
   - `VITE_SUPABASE_ANON_KEY` (required)
   - `VITE_YOUTUBE_API_KEY` (optional — enables live search inside **ADD Class**)
   - `GEMINI_API_KEY` (optional — enables fresh daily Gemini drills on `/api/daily-drill`)
4. Deploy! Share the Vercel URL with your 2–3 study partners — each creates their own login and gets a private workspace with their own 101-chapter syllabus automatically seeded on first sign-in.
