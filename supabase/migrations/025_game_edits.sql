-- 025: Owners propose changes to their live (approved) games.
-- The proposal waits here while the live page stays as it is; an admin
-- approves it (the server copies `changes` onto the game) or rejects it.
-- Rows are written only by the server (service role) after its own checks,
-- so there are no INSERT/UPDATE/DELETE policies.

BEGIN;

CREATE TABLE IF NOT EXISTS public.game_edits (
  id               UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  game_id          UUID NOT NULL REFERENCES public.games(id) ON DELETE CASCADE,
  submitted_by     UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  -- Whitelisted game columns, built by the server from a validated submission.
  changes          JSONB NOT NULL CHECK (jsonb_typeof(changes) = 'object'),
  status           TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
  rejection_reason TEXT CHECK (rejection_reason IS NULL OR length(rejection_reason) <= 1000),
  reviewed_by      UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  reviewed_at      TIMESTAMPTZ,
  created_at       TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at       TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- At most one proposal waiting per game; a new one replaces it.
CREATE UNIQUE INDEX IF NOT EXISTS game_edits_one_pending ON public.game_edits(game_id) WHERE status = 'pending';
CREATE INDEX IF NOT EXISTS game_edits_status_idx ON public.game_edits(status, created_at DESC);

ALTER TABLE public.game_edits ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS game_edits_admin_read ON public.game_edits;
CREATE POLICY game_edits_admin_read ON public.game_edits FOR SELECT
  USING (is_admin_or_above(auth.uid()));

DROP POLICY IF EXISTS game_edits_owner_read ON public.game_edits;
CREATE POLICY game_edits_owner_read ON public.game_edits FOR SELECT
  USING (submitted_by = auth.uid());

COMMIT;
