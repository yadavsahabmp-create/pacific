-- Pacific v1.1 Migration (Safe to run multiple times on existing database)
-- Adds:
--   1. youtube_cache table for server-side /api/youtube caching
--   2. Spaced Revision (3 / 7 / 21 day) columns on red_flag_items

-- 1. YouTube API Cache (shared across students to save YouTube Data API quota)
CREATE TABLE IF NOT EXISTS public.youtube_cache (
  cache_key TEXT PRIMARY KEY,
  payload JSONB NOT NULL,
  expires_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_youtube_cache_expires_at
  ON public.youtube_cache (expires_at);

ALTER TABLE public.youtube_cache ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Authenticated users can read youtube cache" ON public.youtube_cache;
CREATE POLICY "Authenticated users can read youtube cache"
  ON public.youtube_cache FOR SELECT
  TO authenticated
  USING (true);

-- 2. Spaced Revision (3 / 7 / 21 days) columns on red_flag_items
ALTER TABLE public.red_flag_items
  ADD COLUMN IF NOT EXISTS revision_stage INT NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS next_review_date DATE DEFAULT CURRENT_DATE,
  ADD COLUMN IF NOT EXISTS last_reviewed_at TIMESTAMPTZ;

-- Backfill existing rows cleanly without losing data
UPDATE public.red_flag_items
SET
  revision_stage = CASE WHEN is_revised THEN 4 ELSE 0 END,
  next_review_date = CASE WHEN is_revised THEN NULL ELSE CURRENT_DATE END
WHERE next_review_date IS NULL
  AND last_reviewed_at IS NULL
  AND revision_stage = 0;

CREATE INDEX IF NOT EXISTS idx_red_flag_items_next_review
  ON public.red_flag_items (user_id, next_review_date);
