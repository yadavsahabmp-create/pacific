-- Pacific v1.3 Migration: Profile ID, Basic Info & Auto-Profile Trigger
-- Safe to run multiple times on existing Supabase database.
-- Keeps ALL existing user history & RLS isolation intact.

-- 1. Extend existing public.profiles table with basic student info + unique Profile ID (handle)
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS handle TEXT,
  ADD COLUMN IF NOT EXISTS target_exam TEXT DEFAULT 'SSC CGL',
  ADD COLUMN IF NOT EXISTS target_year INT DEFAULT 2027,
  ADD COLUMN IF NOT EXISTS city TEXT DEFAULT '',
  ADD COLUMN IF NOT EXISTS bio TEXT DEFAULT '',
  ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ NOT NULL DEFAULT now();

-- Ensure unique Profile ID (@handle) ignoring NULLs
CREATE UNIQUE INDEX IF NOT EXISTS idx_profiles_handle_unique
  ON public.profiles (LOWER(handle))
  WHERE handle IS NOT NULL;

-- Backfill handle for existing users who don't have one yet
UPDATE public.profiles p
SET handle = LOWER(
  REGEXP_REPLACE(
    COALESCE(NULLIF(p.display_name, ''), 'student'),
    '[^a-zA-Z0-9]+',
    '_',
    'g'
  )
) || '_' || SUBSTR(REPLACE(p.user_id::text, '-', ''), 1, 4)
WHERE p.handle IS NULL OR trim(p.handle) = '';

-- 2. Auto-create profile row whenever a new student signs up / creates an account
CREATE OR REPLACE FUNCTION public.handle_new_pacific_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_base TEXT;
  v_handle TEXT;
BEGIN
  v_base := LOWER(REGEXP_REPLACE(SPLIT_PART(COALESCE(NEW.email, 'student'), '@', 1), '[^a-zA-Z0-9]+', '_', 'g'));
  IF v_base = '' THEN
    v_base := 'student';
  END IF;
  v_handle := v_base || '_' || SUBSTR(REPLACE(NEW.id::text, '-', ''), 1, 4);

  INSERT INTO public.profiles (user_id, display_name, handle, avatar_color)
  VALUES (
    NEW.id,
    INITCAP(SPLIT_PART(COALESCE(NEW.email, 'Student'), '@', 1)),
    v_handle,
    '#1d5a73'
  )
  ON CONFLICT (user_id) DO NOTHING;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created_pacific_profile ON auth.users;
CREATE TRIGGER on_auth_user_created_pacific_profile
  AFTER INSERT ON auth.users
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_new_pacific_user();

-- 3. RLS check (users can only insert/update their own profile)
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
