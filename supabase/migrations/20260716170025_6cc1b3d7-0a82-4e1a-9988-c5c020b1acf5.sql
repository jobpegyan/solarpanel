
CREATE TABLE public.deposit_transactions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  lease_id uuid NOT NULL REFERENCES public.leases(id) ON DELETE CASCADE,
  tenant_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  transaction_type text NOT NULL CHECK (transaction_type IN ('deposit','deduction','refund')),
  amount numeric(12,2) NOT NULL CHECK (amount > 0),
  transaction_date date NOT NULL DEFAULT CURRENT_DATE,
  reason text,
  refund_status text CHECK (refund_status IN ('pending','processed')),
  method text,
  reference text,
  notes text,
  created_by uuid REFERENCES auth.users(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_deposit_tx_lease ON public.deposit_transactions(lease_id);
CREATE INDEX idx_deposit_tx_tenant ON public.deposit_transactions(tenant_id);
CREATE INDEX idx_deposit_tx_type ON public.deposit_transactions(transaction_type);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.deposit_transactions TO authenticated;
GRANT ALL ON public.deposit_transactions TO service_role;

ALTER TABLE public.deposit_transactions ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Admins view all deposit tx" ON public.deposit_transactions
  FOR SELECT TO authenticated USING (has_role(auth.uid(), 'admin'::app_role));
CREATE POLICY "Admins insert deposit tx" ON public.deposit_transactions
  FOR INSERT TO authenticated WITH CHECK (has_role(auth.uid(), 'admin'::app_role));
CREATE POLICY "Admins update deposit tx" ON public.deposit_transactions
  FOR UPDATE TO authenticated USING (has_role(auth.uid(), 'admin'::app_role));
CREATE POLICY "Admins delete deposit tx" ON public.deposit_transactions
  FOR DELETE TO authenticated USING (has_role(auth.uid(), 'admin'::app_role));
CREATE POLICY "Tenants view own deposit tx" ON public.deposit_transactions
  FOR SELECT TO authenticated USING (auth.uid() = tenant_id);

CREATE TRIGGER trg_deposit_tx_updated
  BEFORE UPDATE ON public.deposit_transactions
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- Seed existing security deposits as initial 'deposit' ledger entries
INSERT INTO public.deposit_transactions (lease_id, tenant_id, transaction_type, amount, transaction_date, reason)
SELECT id, tenant_id, 'deposit', security_deposit, start_date, 'Initial security deposit'
FROM public.leases
WHERE security_deposit > 0;
