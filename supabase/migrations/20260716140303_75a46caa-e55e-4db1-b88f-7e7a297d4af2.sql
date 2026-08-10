-- Core domain tables for Rent & Loan Manager

-- ROOMS
CREATE TABLE public.rooms (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  room_number text NOT NULL UNIQUE,
  floor text,
  type text NOT NULL DEFAULT 'single',
  monthly_rent numeric(12,2) NOT NULL DEFAULT 0,
  security_deposit numeric(12,2) NOT NULL DEFAULT 0,
  status text NOT NULL DEFAULT 'vacant', -- vacant | occupied | maintenance
  description text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.rooms TO authenticated;
GRANT ALL ON public.rooms TO service_role;
ALTER TABLE public.rooms ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Everyone auth can view rooms" ON public.rooms FOR SELECT TO authenticated USING (true);
CREATE POLICY "Admins manage rooms insert" ON public.rooms FOR INSERT TO authenticated WITH CHECK (has_role(auth.uid(),'admin'));
CREATE POLICY "Admins manage rooms update" ON public.rooms FOR UPDATE TO authenticated USING (has_role(auth.uid(),'admin'));
CREATE POLICY "Admins manage rooms delete" ON public.rooms FOR DELETE TO authenticated USING (has_role(auth.uid(),'admin'));
CREATE TRIGGER trg_rooms_updated BEFORE UPDATE ON public.rooms FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
CREATE INDEX idx_rooms_status ON public.rooms(status);

-- LEASES (tenant assigned to room)
CREATE TABLE public.leases (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  room_id uuid NOT NULL REFERENCES public.rooms(id) ON DELETE RESTRICT,
  start_date date NOT NULL,
  end_date date,
  monthly_rent numeric(12,2) NOT NULL,
  security_deposit numeric(12,2) NOT NULL DEFAULT 0,
  status text NOT NULL DEFAULT 'active', -- active | ended | terminated
  notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.leases TO authenticated;
GRANT ALL ON public.leases TO service_role;
ALTER TABLE public.leases ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Admins view all leases" ON public.leases FOR SELECT TO authenticated USING (has_role(auth.uid(),'admin'));
CREATE POLICY "Tenants view own leases" ON public.leases FOR SELECT TO authenticated USING (auth.uid() = tenant_id);
CREATE POLICY "Admins insert leases" ON public.leases FOR INSERT TO authenticated WITH CHECK (has_role(auth.uid(),'admin'));
CREATE POLICY "Admins update leases" ON public.leases FOR UPDATE TO authenticated USING (has_role(auth.uid(),'admin'));
CREATE POLICY "Admins delete leases" ON public.leases FOR DELETE TO authenticated USING (has_role(auth.uid(),'admin'));
CREATE TRIGGER trg_leases_updated BEFORE UPDATE ON public.leases FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
CREATE INDEX idx_leases_tenant ON public.leases(tenant_id);
CREATE INDEX idx_leases_room ON public.leases(room_id);
CREATE INDEX idx_leases_status ON public.leases(status);

-- RENT PAYMENTS
CREATE TABLE public.rent_payments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  lease_id uuid NOT NULL REFERENCES public.leases(id) ON DELETE CASCADE,
  tenant_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  amount numeric(12,2) NOT NULL,
  due_date date NOT NULL,
  paid_date date,
  status text NOT NULL DEFAULT 'pending', -- pending | paid | overdue
  method text,
  reference text,
  notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.rent_payments TO authenticated;
GRANT ALL ON public.rent_payments TO service_role;
ALTER TABLE public.rent_payments ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Admins view all rent" ON public.rent_payments FOR SELECT TO authenticated USING (has_role(auth.uid(),'admin'));
CREATE POLICY "Tenants view own rent" ON public.rent_payments FOR SELECT TO authenticated USING (auth.uid() = tenant_id);
CREATE POLICY "Admins insert rent" ON public.rent_payments FOR INSERT TO authenticated WITH CHECK (has_role(auth.uid(),'admin'));
CREATE POLICY "Admins update rent" ON public.rent_payments FOR UPDATE TO authenticated USING (has_role(auth.uid(),'admin'));
CREATE POLICY "Admins delete rent" ON public.rent_payments FOR DELETE TO authenticated USING (has_role(auth.uid(),'admin'));
CREATE TRIGGER trg_rent_updated BEFORE UPDATE ON public.rent_payments FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
CREATE INDEX idx_rent_lease ON public.rent_payments(lease_id);
CREATE INDEX idx_rent_tenant ON public.rent_payments(tenant_id);
CREATE INDEX idx_rent_status ON public.rent_payments(status);

-- LOANS
CREATE TABLE public.loans (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  principal numeric(12,2) NOT NULL,
  interest_rate numeric(6,3) NOT NULL DEFAULT 0,
  tenure_months integer NOT NULL DEFAULT 1,
  emi_amount numeric(12,2) NOT NULL DEFAULT 0,
  start_date date NOT NULL,
  status text NOT NULL DEFAULT 'active', -- active | closed | defaulted
  purpose text,
  notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.loans TO authenticated;
GRANT ALL ON public.loans TO service_role;
ALTER TABLE public.loans ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Admins view all loans" ON public.loans FOR SELECT TO authenticated USING (has_role(auth.uid(),'admin'));
CREATE POLICY "Tenants view own loans" ON public.loans FOR SELECT TO authenticated USING (auth.uid() = tenant_id);
CREATE POLICY "Admins insert loans" ON public.loans FOR INSERT TO authenticated WITH CHECK (has_role(auth.uid(),'admin'));
CREATE POLICY "Admins update loans" ON public.loans FOR UPDATE TO authenticated USING (has_role(auth.uid(),'admin'));
CREATE POLICY "Admins delete loans" ON public.loans FOR DELETE TO authenticated USING (has_role(auth.uid(),'admin'));
CREATE TRIGGER trg_loans_updated BEFORE UPDATE ON public.loans FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
CREATE INDEX idx_loans_tenant ON public.loans(tenant_id);
CREATE INDEX idx_loans_status ON public.loans(status);

-- LOAN PAYMENTS (EMI installments)
CREATE TABLE public.loan_payments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  loan_id uuid NOT NULL REFERENCES public.loans(id) ON DELETE CASCADE,
  tenant_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  amount numeric(12,2) NOT NULL,
  due_date date NOT NULL,
  paid_date date,
  status text NOT NULL DEFAULT 'pending', -- pending | paid | overdue
  method text,
  reference text,
  notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.loan_payments TO authenticated;
GRANT ALL ON public.loan_payments TO service_role;
ALTER TABLE public.loan_payments ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Admins view all loan pay" ON public.loan_payments FOR SELECT TO authenticated USING (has_role(auth.uid(),'admin'));
CREATE POLICY "Tenants view own loan pay" ON public.loan_payments FOR SELECT TO authenticated USING (auth.uid() = tenant_id);
CREATE POLICY "Admins insert loan pay" ON public.loan_payments FOR INSERT TO authenticated WITH CHECK (has_role(auth.uid(),'admin'));
CREATE POLICY "Admins update loan pay" ON public.loan_payments FOR UPDATE TO authenticated USING (has_role(auth.uid(),'admin'));
CREATE POLICY "Admins delete loan pay" ON public.loan_payments FOR DELETE TO authenticated USING (has_role(auth.uid(),'admin'));
CREATE TRIGGER trg_loanpay_updated BEFORE UPDATE ON public.loan_payments FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
CREATE INDEX idx_loanpay_loan ON public.loan_payments(loan_id);
CREATE INDEX idx_loanpay_tenant ON public.loan_payments(tenant_id);
CREATE INDEX idx_loanpay_status ON public.loan_payments(status);
