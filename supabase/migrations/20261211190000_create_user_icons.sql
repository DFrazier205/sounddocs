-- "My Icons": a personal, searchable icon library for stage plots.
-- Files live in the public "user-icons" storage bucket under <user_id>/<file>,
-- metadata (name, tags) lives in public.user_icons.

CREATE TABLE IF NOT EXISTS public.user_icons (
    id uuid NOT NULL DEFAULT gen_random_uuid(),
    user_id uuid NOT NULL DEFAULT auth.uid(),
    name text NOT NULL,
    tags text[] NOT NULL DEFAULT '{}',
    storage_path text NOT NULL,
    public_url text NOT NULL,
    created_at timestamp with time zone NOT NULL DEFAULT now(),
    CONSTRAINT user_icons_pkey PRIMARY KEY (id),
    CONSTRAINT user_icons_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE,
    CONSTRAINT user_icons_storage_path_unique UNIQUE (storage_path)
);

CREATE INDEX IF NOT EXISTS user_icons_user_id_idx ON public.user_icons (user_id);

ALTER TABLE public.user_icons ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users manage their own icons" ON public.user_icons;
CREATE POLICY "Users manage their own icons"
ON public.user_icons
FOR ALL
TO authenticated
USING (auth.uid() = user_id)
WITH CHECK (auth.uid() = user_id);

COMMENT ON TABLE public.user_icons IS 'Per-user icon library used by the stage plot "My Icons" toolbar.';

-- Storage bucket. Public read so icons render in shared plots and exports;
-- only the owner can write or delete files in their own folder.
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
    'user-icons',
    'user-icons',
    true,
    2097152,
    ARRAY['image/png', 'image/jpeg', 'image/webp', 'image/gif', 'image/svg+xml']
)
ON CONFLICT (id) DO UPDATE
SET public = EXCLUDED.public,
    file_size_limit = EXCLUDED.file_size_limit,
    allowed_mime_types = EXCLUDED.allowed_mime_types;

DROP POLICY IF EXISTS "user-icons public read" ON storage.objects;
CREATE POLICY "user-icons public read"
ON storage.objects FOR SELECT
USING (bucket_id = 'user-icons');

DROP POLICY IF EXISTS "user-icons owner insert" ON storage.objects;
CREATE POLICY "user-icons owner insert"
ON storage.objects FOR INSERT TO authenticated
WITH CHECK (bucket_id = 'user-icons' AND (storage.foldername(name))[1] = auth.uid()::text);

DROP POLICY IF EXISTS "user-icons owner update" ON storage.objects;
CREATE POLICY "user-icons owner update"
ON storage.objects FOR UPDATE TO authenticated
USING (bucket_id = 'user-icons' AND (storage.foldername(name))[1] = auth.uid()::text);

DROP POLICY IF EXISTS "user-icons owner delete" ON storage.objects;
CREATE POLICY "user-icons owner delete"
ON storage.objects FOR DELETE TO authenticated
USING (bucket_id = 'user-icons' AND (storage.foldername(name))[1] = auth.uid()::text);
