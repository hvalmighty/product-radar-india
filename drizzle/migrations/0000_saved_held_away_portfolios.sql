CREATE TABLE public.saved_portfolios (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 owner_hash text NOT NULL,
 region text NOT NULL,
 name text NOT NULL,
 data jsonb NOT NULL,
 saved_at timestamptz NOT NULL DEFAULT now()
);
GRANT ALL ON public.saved_portfolios TO service_role;
REVOKE ALL ON public.saved_portfolios FROM anon, authenticated;
ALTER TABLE public.saved_portfolios ENABLE ROW LEVEL SECURITY;
CREATE POLICY "No direct access to private portfolios" ON public.saved_portfolios FOR ALL TO anon, authenticated USING (false) WITH CHECK (false);
CREATE INDEX saved_portfolios_owner_region_date_idx ON public.saved_portfolios(owner_hash, region, saved_at DESC);