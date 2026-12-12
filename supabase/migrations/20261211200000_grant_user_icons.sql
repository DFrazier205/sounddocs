-- Signed-in users need table privileges on user_icons; RLS still limits
-- each user to their own rows.
GRANT SELECT, INSERT, UPDATE, DELETE ON public.user_icons TO authenticated;
