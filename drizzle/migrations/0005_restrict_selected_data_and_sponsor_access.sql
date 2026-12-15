-- Keep internal retrieval chunks server-only.
DROP POLICY IF EXISTS "rag_chunks readable by everyone" ON public.rag_chunks;
REVOKE SELECT ON public.rag_chunks FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.rag_chunks TO service_role;

-- Expose only per-course community totals publicly; keep detailed reads admin-only.
DROP POLICY IF EXISTS "Anyone can view community vote scores" ON public.community_votes;
REVOKE SELECT ON public.community_votes FROM anon;
GRANT SELECT ON public.community_votes TO authenticated;

CREATE POLICY "Admins can view community votes"
ON public.community_votes
FOR SELECT
TO authenticated
USING ((select public.has_role((select auth.uid()), 'admin')));

CREATE OR REPLACE FUNCTION public.get_community_vote_totals()
RETURNS TABLE(course_id uuid, vote_count integer, score_total integer)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT v.course_id, count(*)::integer AS vote_count, sum(v.score)::integer AS score_total
  FROM public.community_votes v
  GROUP BY v.course_id;
$$;

REVOKE ALL ON FUNCTION public.get_community_vote_totals() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_community_vote_totals() TO anon, authenticated, service_role;

-- Sponsor files remain available through signed URLs; only admins may list/read objects.
DROP POLICY IF EXISTS "Sponsor logos are publicly readable" ON storage.objects;

CREATE POLICY "Admins can read sponsor logos"
ON storage.objects
FOR SELECT
TO authenticated
USING (
  bucket_id = 'sponsors'
  AND (select public.has_role((select auth.uid()), 'admin'))
);