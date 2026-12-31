-- Pacific v1.2 Migration: Discuss Group + View-Only Streak Panel
-- Safe to run multiple times on existing database.

-- 1. Student Display Profiles (so emails are NEVER exposed in chat or streak board)
CREATE TABLE IF NOT EXISTS public.profiles (
  user_id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  display_name TEXT NOT NULL,
  avatar_color TEXT NOT NULL DEFAULT '#4f46e5',
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Authenticated users read profiles" ON public.profiles;
CREATE POLICY "Authenticated users read profiles"
  ON public.profiles FOR SELECT
  TO authenticated
  USING (true);

DROP POLICY IF EXISTS "Users upsert own profile" ON public.profiles;
CREATE POLICY "Users upsert own profile"
  ON public.profiles FOR INSERT
  TO authenticated
  WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users update own profile" ON public.profiles;
CREATE POLICY "Users update own profile"
  ON public.profiles FOR UPDATE
  TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

-- Auto-populate profile row for existing users using email prefix (editable inside app)
INSERT INTO public.profiles (user_id, display_name)
SELECT
  id,
  INITCAP(SPLIT_PART(COALESCE(email, 'Student'), '@', 1))
FROM auth.users
ON CONFLICT (user_id) DO NOTHING;

-- 2. Shared Discuss Group Messages (realtime chat for all logged-in Pacific students)
CREATE TABLE IF NOT EXISTS public.group_messages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  body TEXT NOT NULL CHECK (char_length(trim(body)) > 0 AND char_length(body) <= 2000),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_group_messages_created_at
  ON public.group_messages (created_at DESC);

ALTER TABLE public.group_messages ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Authenticated users read group messages" ON public.group_messages;
CREATE POLICY "Authenticated users read group messages"
  ON public.group_messages FOR SELECT
  TO authenticated
  USING (true);

DROP POLICY IF EXISTS "Users post own group messages" ON public.group_messages;
CREATE POLICY "Users post own group messages"
  ON public.group_messages FOR INSERT
  TO authenticated
  WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users delete own group messages" ON public.group_messages;
CREATE POLICY "Users delete own group messages"
  ON public.group_messages FOR DELETE
  TO authenticated
  USING (auth.uid() = user_id);

-- Enable Realtime updates for Discuss Group (ignore error if already added)
DO $$
BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE public.group_messages;
EXCEPTION WHEN duplicate_object THEN
  NULL;
END $$;

-- 3. View-Only Streak Panel RPC (exposes ONLY daily read-only stats, NO emails/edit rights)
CREATE OR REPLACE FUNCTION public.get_group_daily_board(p_date DATE DEFAULT CURRENT_DATE)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_result JSONB;
  v_total_syllabus INT;
BEGIN
  SELECT GREATEST(COUNT(*), 1) INTO v_total_syllabus FROM public.master_syllabus;

  SELECT COALESCE(jsonb_agg(row_data ORDER BY (row_data->>'focus_minutes_today')::numeric DESC, (row_data->>'streak')::int DESC), '[]'::jsonb)
  INTO v_result
  FROM (
    SELECT jsonb_build_object(
      'user_id', u.id,
      'display_name', COALESCE(p.display_name, INITCAP(SPLIT_PART(COALESCE(u.email, 'Student'), '@', 1))),
      'avatar_color', COALESCE(p.avatar_color, '#4f46e5'),

      -- Syllabus progress
      'syllabus_completed', (
        SELECT COUNT(*) FROM public.syllabus_progress sp
        WHERE sp.user_id = u.id AND sp.is_completed = true
      ),
      'syllabus_total', v_total_syllabus,

      -- Focus minutes on selected date
      'focus_minutes_today', (
        SELECT COALESCE(SUM(fs.completed_minutes), 0)
        FROM public.focus_sessions fs
        WHERE fs.user_id = u.id AND fs.session_date = p_date
      ),

      -- Consecutive focus streak (days ending today or yesterday)
      'streak', (
        WITH active_days AS (
          SELECT DISTINCT session_date::date AS d
          FROM public.focus_sessions
          WHERE user_id = u.id AND completed_minutes > 0
        ),
        anchor AS (
          SELECT CASE
            WHEN EXISTS (SELECT 1 FROM active_days WHERE d = CURRENT_DATE) THEN CURRENT_DATE
            WHEN EXISTS (SELECT 1 FROM active_days WHERE d = CURRENT_DATE - 1) THEN CURRENT_DATE - 1
            ELSE NULL
          END AS start_d
        ),
        numbered AS (
          SELECT d, ROW_NUMBER() OVER (ORDER BY d DESC) AS rn
          FROM active_days, anchor
          WHERE anchor.start_d IS NOT NULL AND d <= anchor.start_d
        )
        SELECT COUNT(*)
        FROM numbered, anchor
        WHERE anchor.start_d IS NOT NULL
          AND d = anchor.start_d - (rn - 1)::int
      ),

      -- Lectures added on selected date (view-only list)
      'lectures_total', (
        SELECT COUNT(*) FROM public.lectures l
        WHERE l.user_id = u.id AND l.lecture_date = p_date
      ),
      'lectures_watched', (
        SELECT COUNT(*) FROM public.lectures l
        WHERE l.user_id = u.id AND l.lecture_date = p_date AND l.is_watched = true
      ),
      'lectures', (
        SELECT COALESCE(jsonb_agg(
          jsonb_build_object(
            'title', l.title,
            'channel_name', l.channel_name,
            'video_type', l.video_type,
            'is_watched', l.is_watched
          ) ORDER BY l.created_at ASC
        ), '[]'::jsonb)
        FROM public.lectures l
        WHERE l.user_id = u.id AND l.lecture_date = p_date
      ),

      -- Mock log on selected date (or null if none today)
      'today_mock', (
        SELECT jsonb_build_object(
          'label', m.label,
          'mock_date', m.mock_date,
          'maths_marks', m.maths_marks,
          'reasoning_marks', m.reasoning_marks,
          'english_marks', m.english_marks,
          'gk_marks', m.gk_marks,
          'total_marks', m.total_marks
        )
        FROM public.mock_logs m
        WHERE m.user_id = u.id AND m.mock_date = p_date
        ORDER BY m.created_at DESC
        LIMIT 1
      ),

      -- Latest mock overall (for reference when no mock today)
      'latest_mock', (
        SELECT jsonb_build_object(
          'label', m.label,
          'mock_date', m.mock_date,
          'total_marks', m.total_marks
        )
        FROM public.mock_logs m
        WHERE m.user_id = u.id
        ORDER BY m.mock_date DESC, m.created_at DESC
        LIMIT 1
      )
    ) AS row_data
    FROM auth.users u
    LEFT JOIN public.profiles p ON p.user_id = u.id
  ) sub;

  RETURN v_result;
END;
$$;

REVOKE ALL ON FUNCTION public.get_group_daily_board(DATE) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_group_daily_board(DATE) TO authenticated;
