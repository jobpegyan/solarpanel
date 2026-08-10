
-- ============ PROPERTY TYPES ============
CREATE TABLE public.property_types (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  slug text NOT NULL UNIQUE,
  description text,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.property_types TO anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.property_types TO authenticated;
GRANT ALL ON public.property_types TO service_role;
ALTER TABLE public.property_types ENABLE ROW LEVEL SECURITY;
CREATE POLICY "types readable by all" ON public.property_types FOR SELECT USING (true);
CREATE POLICY "types admin manage" ON public.property_types FOR ALL TO authenticated
  USING (public.has_role(auth.uid(),'admin')) WITH CHECK (public.has_role(auth.uid(),'admin'));

-- ============ PROPERTIES ============
CREATE TABLE public.properties (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  code text NOT NULL UNIQUE,
  type_id uuid REFERENCES public.property_types(id) ON DELETE SET NULL,
  building text,
  floor text,
  unit_number text,
  address text,
  description text,
  area_sqft numeric NOT NULL DEFAULT 0 CHECK (area_sqft >= 0),
  price_per_sqft numeric NOT NULL DEFAULT 0 CHECK (price_per_sqft >= 0),
  total_price numeric NOT NULL DEFAULT 0 CHECK (total_price >= 0),
  booking_amount numeric NOT NULL DEFAULT 0 CHECK (booking_amount >= 0),
  min_down_payment numeric NOT NULL DEFAULT 0 CHECK (min_down_payment >= 0),
  max_down_payment numeric CHECK (max_down_payment IS NULL OR max_down_payment >= 0),
  status text NOT NULL DEFAULT 'available'
    CHECK (status IN ('available','booked','sold','blocked','maintenance')),
  amenities text[] NOT NULL DEFAULT '{}',
  gallery jsonb NOT NULL DEFAULT '[]'::jsonb,
  is_archived boolean NOT NULL DEFAULT false,
  is_public boolean NOT NULL DEFAULT false,
  public_slug text UNIQUE,
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX idx_properties_status ON public.properties(status);
CREATE INDEX idx_properties_type ON public.properties(type_id);
CREATE INDEX idx_properties_building ON public.properties(building);
GRANT SELECT ON public.properties TO anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.properties TO authenticated;
GRANT ALL ON public.properties TO service_role;
ALTER TABLE public.properties ENABLE ROW LEVEL SECURITY;
CREATE POLICY "properties public read" ON public.properties FOR SELECT TO anon
  USING (is_public = true AND is_archived = false);
CREATE POLICY "properties auth read" ON public.properties FOR SELECT TO authenticated USING (true);
CREATE POLICY "properties admin manage" ON public.properties FOR ALL TO authenticated
  USING (public.has_role(auth.uid(),'admin')) WITH CHECK (public.has_role(auth.uid(),'admin'));

-- ============ BOOKINGS ============
CREATE TABLE public.property_bookings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  property_id uuid NOT NULL REFERENCES public.properties(id) ON DELETE CASCADE,
  buyer_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  booking_amount numeric NOT NULL DEFAULT 0 CHECK (booking_amount >= 0),
  booking_date date NOT NULL DEFAULT CURRENT_DATE,
  status text NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending','approved','cancelled','rejected')),
  notes text,
  admin_note text,
  reviewed_by uuid,
  reviewed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX idx_pbookings_buyer ON public.property_bookings(buyer_id);
CREATE INDEX idx_pbookings_property ON public.property_bookings(property_id);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.property_bookings TO authenticated;
GRANT ALL ON public.property_bookings TO service_role;
ALTER TABLE public.property_bookings ENABLE ROW LEVEL SECURITY;
CREATE POLICY "bookings admin all" ON public.property_bookings FOR ALL TO authenticated
  USING (public.has_role(auth.uid(),'admin')) WITH CHECK (public.has_role(auth.uid(),'admin'));
CREATE POLICY "bookings own read" ON public.property_bookings FOR SELECT TO authenticated
  USING (buyer_id = auth.uid());
CREATE POLICY "bookings own create" ON public.property_bookings FOR INSERT TO authenticated
  WITH CHECK (buyer_id = auth.uid() AND status = 'pending');

-- ============ SALES ============
CREATE TABLE public.property_sales (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  property_id uuid NOT NULL REFERENCES public.properties(id) ON DELETE CASCADE,
  buyer_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  booking_id uuid REFERENCES public.property_bookings(id) ON DELETE SET NULL,
  sale_price numeric NOT NULL CHECK (sale_price >= 0),
  booking_amount numeric NOT NULL DEFAULT 0 CHECK (booking_amount >= 0),
  down_payment numeric NOT NULL DEFAULT 0 CHECK (down_payment >= 0),
  financed_amount numeric NOT NULL DEFAULT 0 CHECK (financed_amount >= 0),
  interest_rate numeric NOT NULL DEFAULT 0 CHECK (interest_rate >= 0),
  interest_method text NOT NULL DEFAULT 'reducing'
    CHECK (interest_method IN ('reducing','flat','simple')),
  frequency text NOT NULL DEFAULT 'monthly'
    CHECK (frequency IN ('monthly','quarterly','half_yearly','yearly','custom')),
  custom_interval_months integer CHECK (custom_interval_months IS NULL OR custom_interval_months > 0),
  tenure_count integer NOT NULL DEFAULT 1 CHECK (tenure_count > 0),
  installment_amount numeric NOT NULL DEFAULT 0,
  processing_fee numeric NOT NULL DEFAULT 0 CHECK (processing_fee >= 0),
  penalty_type text NOT NULL DEFAULT 'fixed_daily'
    CHECK (penalty_type IN ('fixed_daily','fixed_weekly','fixed_monthly','fixed_once','percent_daily','percent_once')),
  penalty_value numeric NOT NULL DEFAULT 0 CHECK (penalty_value >= 0),
  grace_days integer NOT NULL DEFAULT 0 CHECK (grace_days >= 0),
  discount numeric NOT NULL DEFAULT 0 CHECK (discount >= 0),
  start_date date NOT NULL DEFAULT CURRENT_DATE,
  status text NOT NULL DEFAULT 'active'
    CHECK (status IN ('active','completed','cancelled','defaulted')),
  agreement_no text,
  notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX idx_psales_buyer ON public.property_sales(buyer_id);
CREATE INDEX idx_psales_property ON public.property_sales(property_id);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.property_sales TO authenticated;
GRANT ALL ON public.property_sales TO service_role;
ALTER TABLE public.property_sales ENABLE ROW LEVEL SECURITY;
CREATE POLICY "psales admin all" ON public.property_sales FOR ALL TO authenticated
  USING (public.has_role(auth.uid(),'admin')) WITH CHECK (public.has_role(auth.uid(),'admin'));
CREATE POLICY "psales own read" ON public.property_sales FOR SELECT TO authenticated
  USING (buyer_id = auth.uid());

-- ============ INSTALLMENTS ============
CREATE TABLE public.property_installments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  sale_id uuid NOT NULL REFERENCES public.property_sales(id) ON DELETE CASCADE,
  buyer_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  installment_no integer NOT NULL,
  due_date date NOT NULL,
  amount numeric NOT NULL DEFAULT 0,
  principal_component numeric NOT NULL DEFAULT 0,
  interest_component numeric NOT NULL DEFAULT 0,
  penalty_amount numeric NOT NULL DEFAULT 0,
  paid_amount numeric NOT NULL DEFAULT 0,
  paid_date date,
  status text NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending','paid','partial','overdue','waived')),
  notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (sale_id, installment_no)
);
CREATE INDEX idx_pinst_sale ON public.property_installments(sale_id);
CREATE INDEX idx_pinst_buyer ON public.property_installments(buyer_id);
CREATE INDEX idx_pinst_due ON public.property_installments(due_date);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.property_installments TO authenticated;
GRANT ALL ON public.property_installments TO service_role;
ALTER TABLE public.property_installments ENABLE ROW LEVEL SECURITY;
CREATE POLICY "pinst admin all" ON public.property_installments FOR ALL TO authenticated
  USING (public.has_role(auth.uid(),'admin')) WITH CHECK (public.has_role(auth.uid(),'admin'));
CREATE POLICY "pinst own read" ON public.property_installments FOR SELECT TO authenticated
  USING (buyer_id = auth.uid());

-- ============ PAYMENTS ============
CREATE TABLE public.property_payments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  sale_id uuid NOT NULL REFERENCES public.property_sales(id) ON DELETE CASCADE,
  buyer_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  installment_id uuid REFERENCES public.property_installments(id) ON DELETE SET NULL,
  payment_date date NOT NULL DEFAULT CURRENT_DATE,
  amount numeric NOT NULL CHECK (amount >= 0),
  principal_component numeric NOT NULL DEFAULT 0,
  interest_component numeric NOT NULL DEFAULT 0,
  penalty_component numeric NOT NULL DEFAULT 0,
  payment_type text NOT NULL DEFAULT 'installment'
    CHECK (payment_type IN ('booking','down_payment','installment','penalty','prepayment','other')),
  mode text,
  reference text,
  receipt_no text,
  status text NOT NULL DEFAULT 'success' CHECK (status IN ('success','pending','failed','refunded')),
  notes text,
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX idx_ppay_sale ON public.property_payments(sale_id);
CREATE INDEX idx_ppay_buyer ON public.property_payments(buyer_id);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.property_payments TO authenticated;
GRANT ALL ON public.property_payments TO service_role;
ALTER TABLE public.property_payments ENABLE ROW LEVEL SECURITY;
CREATE POLICY "ppay admin all" ON public.property_payments FOR ALL TO authenticated
  USING (public.has_role(auth.uid(),'admin')) WITH CHECK (public.has_role(auth.uid(),'admin'));
CREATE POLICY "ppay own read" ON public.property_payments FOR SELECT TO authenticated
  USING (buyer_id = auth.uid());

-- ============ LEDGER ============
CREATE TABLE public.property_ledger_entries (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  sale_id uuid NOT NULL REFERENCES public.property_sales(id) ON DELETE CASCADE,
  buyer_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  entry_date date NOT NULL DEFAULT CURRENT_DATE,
  entry_type text NOT NULL
    CHECK (entry_type IN ('booking','down_payment','installment_due','interest','penalty','payment','discount','adjustment')),
  description text,
  debit numeric NOT NULL DEFAULT 0,
  credit numeric NOT NULL DEFAULT 0,
  reference_id uuid,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX idx_pledger_sale ON public.property_ledger_entries(sale_id);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.property_ledger_entries TO authenticated;
GRANT ALL ON public.property_ledger_entries TO service_role;
ALTER TABLE public.property_ledger_entries ENABLE ROW LEVEL SECURITY;
CREATE POLICY "pledger admin all" ON public.property_ledger_entries FOR ALL TO authenticated
  USING (public.has_role(auth.uid(),'admin')) WITH CHECK (public.has_role(auth.uid(),'admin'));
CREATE POLICY "pledger own read" ON public.property_ledger_entries FOR SELECT TO authenticated
  USING (buyer_id = auth.uid());

-- ============ DOCUMENTS ============
CREATE TABLE public.property_documents (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  property_id uuid REFERENCES public.properties(id) ON DELETE SET NULL,
  sale_id uuid REFERENCES public.property_sales(id) ON DELETE SET NULL,
  category text NOT NULL,
  title text NOT NULL,
  storage_path text NOT NULL,
  mime_type text,
  size_bytes bigint,
  status text NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending','approved','rejected','reupload_requested')),
  review_notes text,
  reviewed_by uuid,
  reviewed_at timestamptz,
  uploaded_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX idx_pdocs_owner ON public.property_documents(owner_id);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.property_documents TO authenticated;
GRANT ALL ON public.property_documents TO service_role;
ALTER TABLE public.property_documents ENABLE ROW LEVEL SECURITY;
CREATE POLICY "pdocs admin all" ON public.property_documents FOR ALL TO authenticated
  USING (public.has_role(auth.uid(),'admin')) WITH CHECK (public.has_role(auth.uid(),'admin'));
CREATE POLICY "pdocs own read" ON public.property_documents FOR SELECT TO authenticated
  USING (owner_id = auth.uid());
CREATE POLICY "pdocs own insert" ON public.property_documents FOR INSERT TO authenticated
  WITH CHECK (owner_id = auth.uid());
CREATE POLICY "pdocs own delete" ON public.property_documents FOR DELETE TO authenticated
  USING (owner_id = auth.uid() AND status <> 'approved');

-- ============ NOTIFICATIONS ============
CREATE TABLE public.property_notifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  title text NOT NULL,
  body text,
  kind text NOT NULL DEFAULT 'info',
  link text,
  read_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX idx_pnotif_user ON public.property_notifications(user_id);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.property_notifications TO authenticated;
GRANT ALL ON public.property_notifications TO service_role;
ALTER TABLE public.property_notifications ENABLE ROW LEVEL SECURITY;
CREATE POLICY "pnotif admin all" ON public.property_notifications FOR ALL TO authenticated
  USING (public.has_role(auth.uid(),'admin')) WITH CHECK (public.has_role(auth.uid(),'admin'));
CREATE POLICY "pnotif own read" ON public.property_notifications FOR SELECT TO authenticated
  USING (user_id = auth.uid());
CREATE POLICY "pnotif own update" ON public.property_notifications FOR UPDATE TO authenticated
  USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());

-- ============ AUDIT LOGS ============
CREATE TABLE public.property_audit_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_id uuid,
  action text NOT NULL,
  entity text NOT NULL,
  entity_id uuid,
  meta jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX idx_paudit_entity ON public.property_audit_logs(entity, entity_id);
GRANT SELECT, INSERT ON public.property_audit_logs TO authenticated;
GRANT ALL ON public.property_audit_logs TO service_role;
ALTER TABLE public.property_audit_logs ENABLE ROW LEVEL SECURITY;
CREATE POLICY "paudit admin read" ON public.property_audit_logs FOR SELECT TO authenticated
  USING (public.has_role(auth.uid(),'admin'));
CREATE POLICY "paudit insert" ON public.property_audit_logs FOR INSERT TO authenticated
  WITH CHECK (actor_id = auth.uid());

-- ============ updated_at triggers ============
CREATE TRIGGER trg_property_types_updated BEFORE UPDATE ON public.property_types
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
CREATE TRIGGER trg_properties_updated BEFORE UPDATE ON public.properties
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
CREATE TRIGGER trg_pbookings_updated BEFORE UPDATE ON public.property_bookings
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
CREATE TRIGGER trg_psales_updated BEFORE UPDATE ON public.property_sales
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
CREATE TRIGGER trg_pinst_updated BEFORE UPDATE ON public.property_installments
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
CREATE TRIGGER trg_ppay_updated BEFORE UPDATE ON public.property_payments
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
CREATE TRIGGER trg_pdocs_updated BEFORE UPDATE ON public.property_documents
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
