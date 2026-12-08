-- 024: Conversations on contact messages.
-- Admins reply to a contact message from the admin panel; the sender reads the
-- thread on the Contact page and can answer back. Replies are written only by
-- the server (service role) after its own checks, so there is no INSERT policy.

BEGIN;

CREATE TABLE IF NOT EXISTS public.contact_replies (
  id          UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  message_id  UUID NOT NULL REFERENCES public.contact_messages(id) ON DELETE CASCADE,
  author_id   UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  from_admin  BOOLEAN NOT NULL,
  body        TEXT NOT NULL CHECK (length(btrim(body)) BETWEEN 1 AND 5000),
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS contact_replies_message_idx ON public.contact_replies(message_id, created_at);

ALTER TABLE public.contact_replies ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS contact_replies_admin_read ON public.contact_replies;
CREATE POLICY contact_replies_admin_read ON public.contact_replies FOR SELECT
  USING (is_admin_or_above(auth.uid()));

DROP POLICY IF EXISTS contact_replies_owner_read ON public.contact_replies;
CREATE POLICY contact_replies_owner_read ON public.contact_replies FOR SELECT
  USING (EXISTS (
    SELECT 1 FROM public.contact_messages m
    WHERE m.id = contact_replies.message_id AND m.user_id = auth.uid()
  ));

-- Senders can read their own messages (the thread's first entry).
DROP POLICY IF EXISTS contact_owner_read ON public.contact_messages;
CREATE POLICY contact_owner_read ON public.contact_messages FOR SELECT
  USING (user_id = auth.uid());

-- New messages always start as 'new'.
DROP POLICY IF EXISTS "contact_auth_insert" ON public.contact_messages;
CREATE POLICY "contact_auth_insert" ON public.contact_messages FOR INSERT
  WITH CHECK (auth.uid() IS NOT NULL AND user_id = auth.uid() AND status = 'new');

COMMIT;
