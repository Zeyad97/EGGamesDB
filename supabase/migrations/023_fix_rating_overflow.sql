-- 023: ratings of 10 failed with "numeric field overflow".
--
-- games.average_rating was DECIMAL(3,2), which holds at most 9.99, while
-- ratings go from 1 to 10. A game whose average reached 10 (for example its
-- first rating being a 10) made the rating trigger fail, so the rating was
-- rejected. Widen the column to numeric(4,2) (up to 99.99) and cast to the
-- same type in the trigger. Everything else in the trigger is unchanged from
-- migration 012.
--
-- Run this whole file in the SQL Editor (nothing selected).
-- Idempotent: safe to run more than once.

BEGIN;

-- The insert policy reads average_rating, and Postgres cannot change the type
-- of a column a policy uses. Drop it, change the column, then recreate it
-- exactly as it is live (same roles and conditions), all in this transaction.
DROP POLICY IF EXISTS games_contributor_insert ON public.games;

ALTER TABLE public.games ALTER COLUMN average_rating TYPE numeric(4,2);

CREATE POLICY games_contributor_insert ON public.games FOR INSERT TO authenticated WITH CHECK (
  public.get_user_role(auth.uid()) IN ('contributor', 'admin', 'super_admin')
  AND (public.is_admin_or_above(auth.uid()) OR (developer_id = auth.uid() AND status IN ('draft', 'pending') AND
   reviewed_by IS NULL AND reviewed_at IS NULL AND rejection_reason IS NULL AND spotlight_at IS NULL AND
   view_count = 0 AND rating_count = 0 AND average_rating = 0 AND metacritic_score IS NULL))
);

CREATE OR REPLACE FUNCTION public.update_game_rating() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE
  previous_role text := current_setting('request.jwt.claim.role', true);
BEGIN
  PERFORM set_config('request.jwt.claim.role', 'service_role', true);
  UPDATE public.games
  SET average_rating = COALESCE((SELECT AVG(rating) FROM public.game_reviews WHERE game_id = COALESCE(NEW.game_id, OLD.game_id)), 0)::numeric(4,2),
      rating_count = (SELECT COUNT(*) FROM public.game_reviews WHERE game_id = COALESCE(NEW.game_id, OLD.game_id))
  WHERE id = COALESCE(NEW.game_id, OLD.game_id);
  PERFORM set_config('request.jwt.claim.role', COALESCE(previous_role, ''), true);
  RETURN NULL;
EXCEPTION WHEN OTHERS THEN
  PERFORM set_config('request.jwt.claim.role', COALESCE(previous_role, ''), true);
  RAISE;
END $$;

COMMIT;
