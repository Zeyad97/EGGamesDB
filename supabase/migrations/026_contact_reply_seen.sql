-- 026: Remember when the sender has seen an admin's reply, so the site can
-- tell them about new replies (a notice after the landing page) until they
-- read them on the Contact page. Set only by the server (service role).

ALTER TABLE public.contact_replies ADD COLUMN IF NOT EXISTS seen_at TIMESTAMPTZ;

CREATE INDEX IF NOT EXISTS contact_replies_unseen_idx ON public.contact_replies(message_id)
  WHERE from_admin AND seen_at IS NULL;
