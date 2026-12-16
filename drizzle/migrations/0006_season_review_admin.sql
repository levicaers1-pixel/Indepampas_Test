-- Seizoensreview (admin): elke host vult apart in, antwoorden gaan pas open als alle drie ingediend hebben.

CREATE TABLE public.season_reviews (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  season text NOT NULL CHECK (season ~ '^S[0-9]{2}$'),
  host text NOT NULL CHECK (host IN ('Lars', 'Levi', 'Niels')),
  user_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  answers jsonb NOT NULL DEFAULT '{}'::jsonb,
  submitted_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (season, host),
  UNIQUE (season, user_id)
);

CREATE TABLE public.season_decisions (
  season text NOT NULL CHECK (season ~ '^S[0-9]{2}$'),
  key text NOT NULL CHECK (key ~ '^[a-z_]{1,40}$'),
  choice text NOT NULL DEFAULT '',
  owner text CHECK (owner IN ('Lars', 'Levi', 'Niels', 'Samen')),
  due date,
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (season, key)
);

ALTER TABLE public.season_reviews ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.season_decisions ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.season_reviews, public.season_decisions FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.season_reviews, public.season_decisions TO authenticated;
GRANT ALL ON public.season_reviews, public.season_decisions TO service_role;

-- Waar zodra alle drie de hosts ingediend hebben.
CREATE OR REPLACE FUNCTION public.season_review_unlocked(_season text)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT count(*) = 3 FROM public.season_reviews
  WHERE season = _season AND submitted_at IS NOT NULL;
$$;
REVOKE ALL ON FUNCTION public.season_review_unlocked(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.season_review_unlocked(text) TO authenticated;

-- Wie is bezig en wie is klaar, zonder de antwoorden prijs te geven.
CREATE OR REPLACE FUNCTION public.season_review_status(_season text)
RETURNS TABLE(host text, submitted boolean, mine boolean)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT public.has_role(auth.uid(), 'admin') THEN
    RAISE EXCEPTION 'Geen toegang';
  END IF;
  RETURN QUERY
    SELECT r.host, r.submitted_at IS NOT NULL, r.user_id = auth.uid()
    FROM public.season_reviews r
    WHERE r.season = _season;
END;
$$;
REVOKE ALL ON FUNCTION public.season_review_status(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.season_review_status(text) TO authenticated;

CREATE POLICY "Admins read own review, all once unlocked" ON public.season_reviews
  FOR SELECT TO authenticated
  USING (public.has_role(auth.uid(), 'admin')
    AND (user_id = auth.uid() OR public.season_review_unlocked(season)));

CREATE POLICY "Admins start own review" ON public.season_reviews
  FOR INSERT TO authenticated
  WITH CHECK (public.has_role(auth.uid(), 'admin') AND user_id = auth.uid() AND submitted_at IS NULL);

-- Zodra alles open staat, ligt alles vast.
CREATE POLICY "Admins edit own review until unlocked" ON public.season_reviews
  FOR UPDATE TO authenticated
  USING (public.has_role(auth.uid(), 'admin') AND user_id = auth.uid()
    AND NOT public.season_review_unlocked(season))
  WITH CHECK (public.has_role(auth.uid(), 'admin') AND user_id = auth.uid());

CREATE POLICY "Admins delete own draft" ON public.season_reviews
  FOR DELETE TO authenticated
  USING (public.has_role(auth.uid(), 'admin') AND user_id = auth.uid() AND submitted_at IS NULL);

CREATE POLICY "Admins manage decisions" ON public.season_decisions
  FOR ALL TO authenticated
  USING (public.has_role(auth.uid(), 'admin'))
  WITH CHECK (public.has_role(auth.uid(), 'admin'));

CREATE TRIGGER season_reviews_set_updated_at BEFORE UPDATE ON public.season_reviews
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE TRIGGER season_decisions_set_updated_at BEFORE UPDATE ON public.season_decisions
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();