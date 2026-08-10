
CREATE TYPE public.loan_application_status AS ENUM ('pending', 'approved', 'rejected', 'cancelled');

CREATE TABLE public.loan_applications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  amount NUMERIC(12,2) NOT NULL CHECK (amount > 0),
  tenure_months INTEGER NOT NULL CHECK (tenure_months > 0 AND tenure_months <= 240),
  purpose TEXT NOT NULL,
  notes TEXT,
  status public.loan_application_status NOT NULL DEFAULT 'pending',
  admin_note TEXT,
  reviewed_by UUID REFERENCES auth.users(id),
  reviewed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.loan_applications TO authenticated;
GRANT ALL ON public.loan_applications TO service_role;

ALTER TABLE public.loan_applications ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Tenants view own applications"
  ON public.loan_applications FOR SELECT
  USING (auth.uid() = tenant_id);

CREATE POLICY "Tenants create own applications"
  ON public.loan_applications FOR INSERT
  WITH CHECK (auth.uid() = tenant_id AND status = 'pending');

CREATE POLICY "Tenants cancel own pending applications"
  ON public.loan_applications FOR UPDATE
  USING (auth.uid() = tenant_id AND status = 'pending')
  WITH CHECK (auth.uid() = tenant_id AND status IN ('pending','cancelled'));

CREATE POLICY "Admins view all applications"
  ON public.loan_applications FOR SELECT
  USING (public.has_role(auth.uid(), 'admin'));

CREATE POLICY "Admins update applications"
  ON public.loan_applications FOR UPDATE
  USING (public.has_role(auth.uid(), 'admin'));

CREATE POLICY "Admins delete applications"
  ON public.loan_applications FOR DELETE
  USING (public.has_role(auth.uid(), 'admin'));

CREATE TRIGGER trg_loan_applications_updated_at
  BEFORE UPDATE ON public.loan_applications
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE INDEX idx_loan_applications_tenant ON public.loan_applications(tenant_id);
CREATE INDEX idx_loan_applications_status ON public.loan_applications(status);
