-- SSC Study Panel v1 — Supabase Schema & Row Level Security (RLS)
-- Designed for 2-3+ students: every student's data is strictly isolated by user_id.
-- Run this entire file in Supabase Dashboard -> SQL Editor -> New Query -> Run.

-- 1. Master Syllabus (shared read-only reference list)
CREATE TABLE IF NOT EXISTS public.master_syllabus (
  id BIGSERIAL PRIMARY KEY,
  subject TEXT NOT NULL,
  section TEXT NOT NULL,
  serial_no INT NOT NULL,
  chapter_name TEXT NOT NULL,
  default_source_1 TEXT,
  default_source_2 TEXT,
  UNIQUE(subject, serial_no)
);

ALTER TABLE public.master_syllabus ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Public read master syllabus" ON public.master_syllabus;
CREATE POLICY "Public read master syllabus"
  ON public.master_syllabus FOR SELECT
  TO authenticated, anon
  USING (true);

-- 2. Per-Student Syllabus Progress (max 2 editable sources + completed/incomplete)
CREATE TABLE IF NOT EXISTS public.syllabus_progress (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  subject TEXT NOT NULL,
  section TEXT NOT NULL,
  serial_no INT NOT NULL,
  chapter_name TEXT NOT NULL,
  source_1 TEXT DEFAULT '',
  source_2 TEXT DEFAULT '',
  is_completed BOOLEAN NOT NULL DEFAULT FALSE,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE(user_id, subject, serial_no)
);

ALTER TABLE public.syllabus_progress ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Users manage own syllabus" ON public.syllabus_progress;
CREATE POLICY "Users manage own syllabus"
  ON public.syllabus_progress FOR ALL
  TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

-- 3. Mock Logs
CREATE TABLE IF NOT EXISTS public.mock_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  label TEXT NOT NULL,
  mock_date DATE NOT NULL DEFAULT CURRENT_DATE,
  maths_marks NUMERIC(6,2) NOT NULL DEFAULT 0,
  reasoning_marks NUMERIC(6,2) NOT NULL DEFAULT 0,
  english_marks NUMERIC(6,2) NOT NULL DEFAULT 0,
  gk_marks NUMERIC(6,2) NOT NULL DEFAULT 0,
  total_marks NUMERIC(7,2) GENERATED ALWAYS AS (maths_marks + reasoning_marks + english_marks + gk_marks) STORED,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.mock_logs ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Users manage own mocks" ON public.mock_logs;
CREATE POLICY "Users manage own mocks"
  ON public.mock_logs FOR ALL
  TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

-- 4. Red Flag Boxes (auto-created via trigger whenever a Mock Log is inserted!)
CREATE TABLE IF NOT EXISTS public.red_flag_boxes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  mock_log_id UUID NOT NULL UNIQUE REFERENCES public.mock_logs(id) ON DELETE CASCADE,
  label TEXT NOT NULL,
  flag_date DATE NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.red_flag_boxes ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Users manage own red flag boxes" ON public.red_flag_boxes;
CREATE POLICY "Users manage own red flag boxes"
  ON public.red_flag_boxes FOR ALL
  TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

-- Trigger: auto-create matching Red Flag box when a mock log is added
CREATE OR REPLACE FUNCTION public.create_red_flag_box_for_mock()
RETURNS TRIGGER AS $$
BEGIN
  INSERT INTO public.red_flag_boxes (user_id, mock_log_id, label, flag_date)
  VALUES (NEW.user_id, NEW.id, NEW.label, NEW.mock_date);
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

DROP TRIGGER IF EXISTS trg_auto_create_red_flag_box ON public.mock_logs;
CREATE TRIGGER trg_auto_create_red_flag_box
  AFTER INSERT ON public.mock_logs
  FOR EACH ROW EXECUTE FUNCTION public.create_red_flag_box_for_mock();

-- 5. Red Flag Items (wrong-question screenshots + Subject/Chapter tags)
CREATE TABLE IF NOT EXISTS public.red_flag_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  red_flag_box_id UUID NOT NULL REFERENCES public.red_flag_boxes(id) ON DELETE CASCADE,
  subject TEXT NOT NULL,
  chapter_name TEXT NOT NULL,
  screenshot_path TEXT,
  screenshot_url TEXT,
  notes TEXT DEFAULT '',
  is_revised BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.red_flag_items ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Users manage own red flag items" ON public.red_flag_items;
CREATE POLICY "Users manage own red flag items"
  ON public.red_flag_items FOR ALL
  TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

-- 6. Focus Lock Sessions (consistency timer & daily streak calculation)
CREATE TABLE IF NOT EXISTS public.focus_sessions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  session_date DATE NOT NULL DEFAULT CURRENT_DATE,
  planned_minutes INT NOT NULL,
  completed_minutes NUMERIC(6,2) NOT NULL DEFAULT 0,
  status TEXT NOT NULL CHECK (status IN ('completed', 'exited_early')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.focus_sessions ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Users manage own focus sessions" ON public.focus_sessions;
CREATE POLICY "Users manage own focus sessions"
  ON public.focus_sessions FOR ALL
  TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

-- 7. Lectures & YouTube Planner (date-indexed, distraction-free video list)
CREATE TABLE IF NOT EXISTS public.lectures (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  lecture_date DATE NOT NULL DEFAULT CURRENT_DATE,
  youtube_video_id TEXT NOT NULL,
  title TEXT NOT NULL,
  channel_name TEXT NOT NULL DEFAULT 'YouTube Creator',
  thumbnail_url TEXT,
  video_type TEXT NOT NULL DEFAULT 'recorded' CHECK (video_type IN ('recorded', 'live', 'upcoming')),
  is_watched BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE(user_id, lecture_date, youtube_video_id)
);

ALTER TABLE public.lectures ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Users manage own lectures" ON public.lectures;
CREATE POLICY "Users manage own lectures"
  ON public.lectures FOR ALL
  TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

-- 8. Daily Drill Cache (shared by date so Gemini API is called at most once per day)
CREATE TABLE IF NOT EXISTS public.daily_drills (
  drill_date DATE PRIMARY KEY,
  payload JSONB NOT NULL,
  source_label TEXT NOT NULL DEFAULT 'Gemini AI + Curated SSC PYQ',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.daily_drills ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Authenticated users can read daily drills" ON public.daily_drills;
CREATE POLICY "Authenticated users can read daily drills"
  ON public.daily_drills FOR SELECT
  TO authenticated
  USING (true);

-- 9. Storage Bucket for Red Flag Screenshots (per-user folder isolation)
INSERT INTO storage.buckets (id, name, public)
VALUES ('red-flag-screenshots', 'red-flag-screenshots', true)
ON CONFLICT (id) DO NOTHING;

DROP POLICY IF EXISTS "Users upload own screenshots" ON storage.objects;
CREATE POLICY "Users upload own screenshots"
  ON storage.objects FOR INSERT
  TO authenticated
  WITH CHECK (
    bucket_id = 'red-flag-screenshots'
    AND (storage.foldername(name))[1] = auth.uid()::text
  );

DROP POLICY IF EXISTS "Users delete own screenshots" ON storage.objects;
CREATE POLICY "Users delete own screenshots"
  ON storage.objects FOR DELETE
  TO authenticated
  USING (
    bucket_id = 'red-flag-screenshots'
    AND (storage.foldername(name))[1] = auth.uid()::text
  );

DROP POLICY IF EXISTS "Public view screenshots" ON storage.objects;
CREATE POLICY "Public view screenshots"
  ON storage.objects FOR SELECT
  TO public
  USING (bucket_id = 'red-flag-screenshots');
