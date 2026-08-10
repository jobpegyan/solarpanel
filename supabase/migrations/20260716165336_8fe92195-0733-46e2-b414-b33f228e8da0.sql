
ALTER TABLE public.loans
  ADD COLUMN IF NOT EXISTS interest_method text NOT NULL DEFAULT 'reducing',
  ADD COLUMN IF NOT EXISTS outstanding_principal numeric(12,2),
  ADD COLUMN IF NOT EXISTS total_penalty numeric(12,2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS closed_at timestamptz,
  ADD COLUMN IF NOT EXISTS closed_reason text,
  ADD COLUMN IF NOT EXISTS renewed_from_loan_id uuid REFERENCES public.loans(id) ON DELETE SET NULL;

UPDATE public.loans SET outstanding_principal = principal WHERE outstanding_principal IS NULL;

ALTER TABLE public.loan_payments
  ADD COLUMN IF NOT EXISTS principal_component numeric(12,2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS interest_component numeric(12,2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS penalty_amount numeric(12,2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS paid_amount numeric(12,2),
  ADD COLUMN IF NOT EXISTS payment_type text NOT NULL DEFAULT 'emi',
  ADD COLUMN IF NOT EXISTS installment_no integer;

ALTER TABLE public.loan_applications
  ADD COLUMN IF NOT EXISTS eligibility_check jsonb;
