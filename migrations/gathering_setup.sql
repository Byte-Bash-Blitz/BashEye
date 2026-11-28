-- Clan gathering points: run once in Supabase SQL editor. Touches nothing old. Safe to re-run.
CREATE TABLE IF NOT EXISTS clan_gatherings (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    clan_id TEXT NOT NULL,
    clan_name TEXT NOT NULL,
    gathering_date DATE NOT NULL,
    posted_by_id TEXT NOT NULL,
    posted_by_name TEXT,
    message_id TEXT,
    points_each INTEGER DEFAULT 3,
    status TEXT DEFAULT 'processing',
    created_at TIMESTAMPTZ DEFAULT NOW(),
    UNIQUE (clan_id, gathering_date)          -- one award per clan per day
);
-- columns of the CG format (also upgrades an earlier version of this table)
ALTER TABLE clan_gatherings ADD COLUMN IF NOT EXISTS clan_code TEXT;
ALTER TABLE clan_gatherings ADD COLUMN IF NOT EXISTS description_key TEXT;     -- e.g. CG-BC2-03Sep26
ALTER TABLE clan_gatherings ADD COLUMN IF NOT EXISTS attendance_count INTEGER;
ALTER TABLE clan_gatherings ADD COLUMN IF NOT EXISTS duration_min INTEGER;
ALTER TABLE clan_gatherings ADD COLUMN IF NOT EXISTS channel_id TEXT;
ALTER TABLE clan_gatherings ADD COLUMN IF NOT EXISTS awarded JSONB DEFAULT '[]'::jsonb;
ALTER TABLE clan_gatherings ADD COLUMN IF NOT EXISTS skipped JSONB DEFAULT '[]'::jsonb;

ALTER TABLE clan_gatherings ENABLE ROW LEVEL SECURITY;
DO $$ BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'clan_gatherings' AND policyname = 'bot all') THEN
        CREATE POLICY "bot all" ON clan_gatherings FOR ALL USING (true) WITH CHECK (true);
    END IF;
END $$;
