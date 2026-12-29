-- Crated recommendation activity — additive, review before deployment.
-- Apply separately in UAT and production via the approved Supabase migration workflow.
BEGIN;
CREATE TABLE public.recommendation_events (
  user_id uuid NOT NULL,
  id uuid NOT NULL,
  project_id text NOT NULL,
  kind text NOT NULL CHECK (kind IN ('matched','queued','player_opened','playlist_saved','playlist_removed')),
  line text CHECK (line IS NULL OR length(btrim(line)) > 0),
  track_id text NOT NULL CHECK (track_id ~ '^[A-Za-z0-9]{22}$'),
  playlist_id text CHECK (playlist_id IS NULL OR playlist_id ~ '^[A-Za-z0-9]{22}$'),
  occurred_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, id),
  FOREIGN KEY (user_id, project_id) REFERENCES public.projects(user_id, id) ON DELETE CASCADE,
  CHECK (kind = 'playlist_removed' OR line IS NOT NULL),
  CHECK (kind NOT IN ('playlist_saved','playlist_removed') OR playlist_id IS NOT NULL)
);
CREATE INDEX recommendation_events_project_time_idx ON public.recommendation_events(user_id,project_id,occurred_at);
ALTER TABLE public.recommendation_events ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.recommendation_events FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT ON TABLE public.recommendation_events TO authenticated;
CREATE POLICY recommendation_events_owner_read ON public.recommendation_events FOR SELECT TO authenticated
 USING ((SELECT auth.uid()) = user_id);
CREATE POLICY recommendation_events_owner_insert ON public.recommendation_events FOR INSERT TO authenticated
 WITH CHECK ((SELECT auth.uid()) = user_id);
COMMIT;
