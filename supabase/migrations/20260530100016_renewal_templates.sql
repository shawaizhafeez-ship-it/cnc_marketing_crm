-- Migration 016: Custom renewal email templates (yearly / expired campaigns)

CREATE TABLE public.renewal_templates (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name          TEXT NOT NULL,
  subject       TEXT NOT NULL,
  html_content  TEXT NOT NULL,
  description   TEXT,
  is_active     BOOLEAN NOT NULL DEFAULT true,
  created_by    UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_renewal_templates_active ON public.renewal_templates(is_active);

COMMENT ON TABLE public.renewal_templates IS
  'Operator-created renewal email templates used by the yearly / expired campaigns on /renewals';

CREATE TRIGGER renewal_templates_updated_at
  BEFORE UPDATE ON public.renewal_templates
  FOR EACH ROW
  EXECUTE FUNCTION public.update_updated_at();

ALTER TABLE public.renewal_templates ENABLE ROW LEVEL SECURITY;

CREATE POLICY renewal_templates_all ON public.renewal_templates
  FOR ALL
  TO authenticated
  USING (public.is_cnc_user())
  WITH CHECK (public.is_cnc_user());
