ALTER TYPE public.app_role ADD VALUE IF NOT EXISTS 'buyer';

CREATE TABLE public.galas (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  gala_number text NOT NULL UNIQUE,
  floor text,
  area_sqft numeric NOT NULL DEFAULT 0,
  sale_price numeric NOT NULL DEFAULT 0,
  status text NOT NULL DEFAULT 'available',
  description text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.galas TO authenticated;
GRANT INSERT, UPDATE, DELETE ON public.galas TO authenticated;
GRANT ALL ON public.galas TO service_role;
ALTER TABLE public.galas ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Everyone auth can view galas" ON public.galas FOR SELECT TO authenticated USING (true);
CREATE POLICY "Admins insert galas" ON public.galas FOR INSERT TO authenticated WITH CHECK (public.has_role(auth.uid(),'admin'));
CREATE POLICY "Admins update galas" ON public.galas FOR UPDATE TO authenticated USING (public.has_role(auth.uid(),'admin'));
CREATE POLICY "Admins delete galas" ON public.galas FOR DELETE TO authenticated USING (public.has_role(auth.uid(),'admin'));

CREATE TABLE public.gala_sales (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  gala_id uuid NOT NULL REFERENCES public.galas(id) ON DELETE CASCADE,
  buyer_id uuid NOT NULL,
  sale_price numeric NOT NULL DEFAULT 0,
  booking_amount numeric NOT NULL DEFAULT 0,
  sale_date date NOT NULL DEFAULT CURRENT_DATE,
  status text NOT NULL DEFAULT 'booked',
  notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX idx_gala_sales_buyer ON public.gala_sales(buyer_id);
CREATE INDEX idx_gala_sales_gala ON public.gala_sales(gala_id);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.gala_sales TO authenticated;
GRANT ALL ON public.gala_sales TO service_role;
ALTER TABLE public.gala_sales ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Admins view all gala sales" ON public.gala_sales FOR SELECT TO authenticated USING (public.has_role(auth.uid(),'admin'));
CREATE POLICY "Buyers view own gala sales" ON public.gala_sales FOR SELECT TO authenticated USING (auth.uid() = buyer_id);
CREATE POLICY "Admins insert gala sales" ON public.gala_sales FOR INSERT TO authenticated WITH CHECK (public.has_role(auth.uid(),'admin'));
CREATE POLICY "Admins update gala sales" ON public.gala_sales FOR UPDATE TO authenticated USING (public.has_role(auth.uid(),'admin'));
CREATE POLICY "Admins delete gala sales" ON public.gala_sales FOR DELETE TO authenticated USING (public.has_role(auth.uid(),'admin'));

CREATE TABLE public.gala_deposit_transactions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  sale_id uuid NOT NULL REFERENCES public.gala_sales(id) ON DELETE CASCADE,
  buyer_id uuid NOT NULL,
  transaction_type text NOT NULL,
  amount numeric NOT NULL,
  transaction_date date NOT NULL DEFAULT CURRENT_DATE,
  reason text,
  refund_status text,
  method text,
  reference text,
  notes text,
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX idx_gala_dep_sale ON public.gala_deposit_transactions(sale_id);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.gala_deposit_transactions TO authenticated;
GRANT ALL ON public.gala_deposit_transactions TO service_role;
ALTER TABLE public.gala_deposit_transactions ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Admins view all gala deposits" ON public.gala_deposit_transactions FOR SELECT TO authenticated USING (public.has_role(auth.uid(),'admin'));
CREATE POLICY "Buyers view own gala deposits" ON public.gala_deposit_transactions FOR SELECT TO authenticated USING (auth.uid() = buyer_id);
CREATE POLICY "Admins insert gala deposits" ON public.gala_deposit_transactions FOR INSERT TO authenticated WITH CHECK (public.has_role(auth.uid(),'admin'));
CREATE POLICY "Admins update gala deposits" ON public.gala_deposit_transactions FOR UPDATE TO authenticated USING (public.has_role(auth.uid(),'admin'));
CREATE POLICY "Admins delete gala deposits" ON public.gala_deposit_transactions FOR DELETE TO authenticated USING (public.has_role(auth.uid(),'admin'));

CREATE TABLE public.gala_loans (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  sale_id uuid NOT NULL REFERENCES public.gala_sales(id) ON DELETE CASCADE,
  buyer_id uuid NOT NULL,
  principal numeric NOT NULL,
  interest_rate numeric NOT NULL DEFAULT 0,
  tenure_months integer NOT NULL DEFAULT 1,
  emi_amount numeric NOT NULL DEFAULT 0,
  interest_method text NOT NULL DEFAULT 'reducing',
  start_date date NOT NULL DEFAULT CURRENT_DATE,
  status text NOT NULL DEFAULT 'active',
  outstanding_principal numeric,
  total_penalty numeric NOT NULL DEFAULT 0,
  purpose text,
  notes text,
  closed_at timestamptz,
  closed_reason text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX idx_gala_loans_buyer ON public.gala_loans(buyer_id);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.gala_loans TO authenticated;
GRANT ALL ON public.gala_loans TO service_role;
ALTER TABLE public.gala_loans ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Admins view all gala loans" ON public.gala_loans FOR SELECT TO authenticated USING (public.has_role(auth.uid(),'admin'));
CREATE POLICY "Buyers view own gala loans" ON public.gala_loans FOR SELECT TO authenticated USING (auth.uid() = buyer_id);
CREATE POLICY "Admins insert gala loans" ON public.gala_loans FOR INSERT TO authenticated WITH CHECK (public.has_role(auth.uid(),'admin'));
CREATE POLICY "Admins update gala loans" ON public.gala_loans FOR UPDATE TO authenticated USING (public.has_role(auth.uid(),'admin'));
CREATE POLICY "Admins delete gala loans" ON public.gala_loans FOR DELETE TO authenticated USING (public.has_role(auth.uid(),'admin'));

CREATE TABLE public.gala_loan_payments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  loan_id uuid NOT NULL REFERENCES public.gala_loans(id) ON DELETE CASCADE,
  buyer_id uuid NOT NULL,
  amount numeric NOT NULL,
  due_date date NOT NULL,
  paid_date date,
  status text NOT NULL DEFAULT 'pending',
  principal_component numeric NOT NULL DEFAULT 0,
  interest_component numeric NOT NULL DEFAULT 0,
  penalty_amount numeric NOT NULL DEFAULT 0,
  paid_amount numeric,
  payment_type text NOT NULL DEFAULT 'emi',
  installment_no integer,
  method text,
  reference text,
  notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX idx_gala_loan_pay_loan ON public.gala_loan_payments(loan_id);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.gala_loan_payments TO authenticated;
GRANT ALL ON public.gala_loan_payments TO service_role;
ALTER TABLE public.gala_loan_payments ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Admins view all gala loan pay" ON public.gala_loan_payments FOR SELECT TO authenticated USING (public.has_role(auth.uid(),'admin'));
CREATE POLICY "Buyers view own gala loan pay" ON public.gala_loan_payments FOR SELECT TO authenticated USING (auth.uid() = buyer_id);
CREATE POLICY "Admins insert gala loan pay" ON public.gala_loan_payments FOR INSERT TO authenticated WITH CHECK (public.has_role(auth.uid(),'admin'));
CREATE POLICY "Admins update gala loan pay" ON public.gala_loan_payments FOR UPDATE TO authenticated USING (public.has_role(auth.uid(),'admin'));
CREATE POLICY "Admins delete gala loan pay" ON public.gala_loan_payments FOR DELETE TO authenticated USING (public.has_role(auth.uid(),'admin'));

CREATE TRIGGER update_galas_updated_at BEFORE UPDATE ON public.galas FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
CREATE TRIGGER update_gala_sales_updated_at BEFORE UPDATE ON public.gala_sales FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
CREATE TRIGGER update_gala_dep_updated_at BEFORE UPDATE ON public.gala_deposit_transactions FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
CREATE TRIGGER update_gala_loans_updated_at BEFORE UPDATE ON public.gala_loans FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
CREATE TRIGGER update_gala_loan_pay_updated_at BEFORE UPDATE ON public.gala_loan_payments FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();