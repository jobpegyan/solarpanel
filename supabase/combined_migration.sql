-- COMBINED SUPABASE MIGRATION SCRIPT

-- ==========================================
-- START: 20260716135822_ddf44506-dfa8-46b3-b6bf-397d66a8545d.sql
-- ==========================================


-- Role enum
DO $ENUM$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'app_role') THEN
    CREATE TYPE public.app_role AS ENUM ('admin', 'tenant');
  END IF;
END $ENUM$;

-- Profiles table
CREATE TABLE IF NOT EXISTS public.profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  full_name TEXT,
  email TEXT,
  phone TEXT,
  address TEXT,
  occupation TEXT,
  avatar_url TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.profiles TO authenticated;
GRANT ALL ON public.profiles TO service_role;
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;

-- User roles table
CREATE TABLE IF NOT EXISTS public.user_roles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  role public.app_role NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE(user_id, role)
);

GRANT SELECT ON public.user_roles TO authenticated;
GRANT ALL ON public.user_roles TO service_role;
ALTER TABLE public.user_roles ENABLE ROW LEVEL SECURITY;

-- Security definer has_role function (avoids RLS recursion)
CREATE OR REPLACE FUNCTION public.has_role(_user_id UUID, _role public.app_role)
RETURNS BOOLEAN
LANGUAGE SQL
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.user_roles
    WHERE user_id = _user_id AND role = _role
  )
$$;

-- Profile RLS policies
DROP POLICY IF EXISTS "Users can view their own profile" ON public.profiles;
CREATE POLICY "Users can view their own profile"
  ON public.profiles FOR SELECT TO authenticated
  USING (auth.uid() = id);

DROP POLICY IF EXISTS "Admins can view all profiles" ON public.profiles;
CREATE POLICY "Admins can view all profiles"
  ON public.profiles FOR SELECT TO authenticated
  USING (public.has_role(auth.uid(), 'admin'));

DROP POLICY IF EXISTS "Users can update their own profile" ON public.profiles;
CREATE POLICY "Users can update their own profile"
  ON public.profiles FOR UPDATE TO authenticated
  USING (auth.uid() = id) WITH CHECK (auth.uid() = id);

DROP POLICY IF EXISTS "Admins can update any profile" ON public.profiles;
CREATE POLICY "Admins can update any profile"
  ON public.profiles FOR UPDATE TO authenticated
  USING (public.has_role(auth.uid(), 'admin'));

DROP POLICY IF EXISTS "Admins can insert profiles" ON public.profiles;
CREATE POLICY "Admins can insert profiles"
  ON public.profiles FOR INSERT TO authenticated
  WITH CHECK (public.has_role(auth.uid(), 'admin'));

DROP POLICY IF EXISTS "Admins can delete profiles" ON public.profiles;
CREATE POLICY "Admins can delete profiles"
  ON public.profiles FOR DELETE TO authenticated
  USING (public.has_role(auth.uid(), 'admin'));

-- User roles RLS policies
DROP POLICY IF EXISTS "Users can view their own roles" ON public.user_roles;
CREATE POLICY "Users can view their own roles"
  ON public.user_roles FOR SELECT TO authenticated
  USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "Admins can view all roles" ON public.user_roles;
CREATE POLICY "Admins can view all roles"
  ON public.user_roles FOR SELECT TO authenticated
  USING (public.has_role(auth.uid(), 'admin'));

-- Trigger: auto-create profile + assign tenant role on signup
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO public.profiles (id, email, full_name)
  VALUES (
    NEW.id,
    NEW.email,
    COALESCE(NEW.raw_user_meta_data->>'full_name', NEW.email)
  );

  INSERT INTO public.user_roles (user_id, role)
  VALUES (NEW.id, 'tenant');

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- updated_at trigger
CREATE OR REPLACE FUNCTION public.update_updated_at_column()
RETURNS TRIGGER LANGUAGE plpgsql SET search_path = public AS $$
BEGIN NEW.updated_at = now(); RETURN NEW; END;
$$;

DROP TRIGGER IF EXISTS update_profiles_updated_at ON public.profiles;
CREATE TRIGGER update_profiles_updated_at
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();


-- ==========================================
-- START: 20260716135838_283562d0-4562-40b8-a4cb-880407a2ca23.sql
-- ==========================================


REVOKE EXECUTE ON FUNCTION public.handle_new_user() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.update_updated_at_column() FROM PUBLIC, anon, authenticated;


-- ==========================================
-- START: 20260716140303_75a46caa-e55e-4db1-b88f-7e7a297d4af2.sql
-- ==========================================

-- Core domain tables for Rent & Loan Manager

-- ROOMS
CREATE TABLE IF NOT EXISTS public.rooms (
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
DROP POLICY IF EXISTS "Everyone auth can view rooms" ON public.rooms;
CREATE POLICY "Everyone auth can view rooms" ON public.rooms FOR SELECT TO authenticated USING (true);
DROP POLICY IF EXISTS "Admins manage rooms insert" ON public.rooms;
CREATE POLICY "Admins manage rooms insert" ON public.rooms FOR INSERT TO authenticated WITH CHECK (has_role(auth.uid(),'admin'));
DROP POLICY IF EXISTS "Admins manage rooms update" ON public.rooms;
CREATE POLICY "Admins manage rooms update" ON public.rooms FOR UPDATE TO authenticated USING (has_role(auth.uid(),'admin'));
DROP POLICY IF EXISTS "Admins manage rooms delete" ON public.rooms;
CREATE POLICY "Admins manage rooms delete" ON public.rooms FOR DELETE TO authenticated USING (has_role(auth.uid(),'admin'));
DROP TRIGGER IF EXISTS trg_rooms_updated ON public.rooms;
CREATE TRIGGER trg_rooms_updated BEFORE UPDATE ON public.rooms FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
CREATE INDEX IF NOT EXISTS idx_rooms_status ON public.rooms(status);

-- LEASES (tenant assigned to room)
CREATE TABLE IF NOT EXISTS public.leases (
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
DROP POLICY IF EXISTS "Admins view all leases" ON public.leases;
CREATE POLICY "Admins view all leases" ON public.leases FOR SELECT TO authenticated USING (has_role(auth.uid(),'admin'));
DROP POLICY IF EXISTS "Tenants view own leases" ON public.leases;
CREATE POLICY "Tenants view own leases" ON public.leases FOR SELECT TO authenticated USING (auth.uid() = tenant_id);
DROP POLICY IF EXISTS "Admins insert leases" ON public.leases;
CREATE POLICY "Admins insert leases" ON public.leases FOR INSERT TO authenticated WITH CHECK (has_role(auth.uid(),'admin'));
DROP POLICY IF EXISTS "Admins update leases" ON public.leases;
CREATE POLICY "Admins update leases" ON public.leases FOR UPDATE TO authenticated USING (has_role(auth.uid(),'admin'));
DROP POLICY IF EXISTS "Admins delete leases" ON public.leases;
CREATE POLICY "Admins delete leases" ON public.leases FOR DELETE TO authenticated USING (has_role(auth.uid(),'admin'));
DROP TRIGGER IF EXISTS trg_leases_updated ON public.leases;
CREATE TRIGGER trg_leases_updated BEFORE UPDATE ON public.leases FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
CREATE INDEX IF NOT EXISTS idx_leases_tenant ON public.leases(tenant_id);
CREATE INDEX IF NOT EXISTS idx_leases_room ON public.leases(room_id);
CREATE INDEX IF NOT EXISTS idx_leases_status ON public.leases(status);

-- RENT PAYMENTS
CREATE TABLE IF NOT EXISTS public.rent_payments (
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
DROP POLICY IF EXISTS "Admins view all rent" ON public.rent_payments;
CREATE POLICY "Admins view all rent" ON public.rent_payments FOR SELECT TO authenticated USING (has_role(auth.uid(),'admin'));
DROP POLICY IF EXISTS "Tenants view own rent" ON public.rent_payments;
CREATE POLICY "Tenants view own rent" ON public.rent_payments FOR SELECT TO authenticated USING (auth.uid() = tenant_id);
DROP POLICY IF EXISTS "Admins insert rent" ON public.rent_payments;
CREATE POLICY "Admins insert rent" ON public.rent_payments FOR INSERT TO authenticated WITH CHECK (has_role(auth.uid(),'admin'));
DROP POLICY IF EXISTS "Admins update rent" ON public.rent_payments;
CREATE POLICY "Admins update rent" ON public.rent_payments FOR UPDATE TO authenticated USING (has_role(auth.uid(),'admin'));
DROP POLICY IF EXISTS "Admins delete rent" ON public.rent_payments;
CREATE POLICY "Admins delete rent" ON public.rent_payments FOR DELETE TO authenticated USING (has_role(auth.uid(),'admin'));
DROP TRIGGER IF EXISTS trg_rent_updated ON public.rent_payments;
CREATE TRIGGER trg_rent_updated BEFORE UPDATE ON public.rent_payments FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
CREATE INDEX IF NOT EXISTS idx_rent_lease ON public.rent_payments(lease_id);
CREATE INDEX IF NOT EXISTS idx_rent_tenant ON public.rent_payments(tenant_id);
CREATE INDEX IF NOT EXISTS idx_rent_status ON public.rent_payments(status);

-- LOANS
CREATE TABLE IF NOT EXISTS public.loans (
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
DROP POLICY IF EXISTS "Admins view all loans" ON public.loans;
CREATE POLICY "Admins view all loans" ON public.loans FOR SELECT TO authenticated USING (has_role(auth.uid(),'admin'));
DROP POLICY IF EXISTS "Tenants view own loans" ON public.loans;
CREATE POLICY "Tenants view own loans" ON public.loans FOR SELECT TO authenticated USING (auth.uid() = tenant_id);
DROP POLICY IF EXISTS "Admins insert loans" ON public.loans;
CREATE POLICY "Admins insert loans" ON public.loans FOR INSERT TO authenticated WITH CHECK (has_role(auth.uid(),'admin'));
DROP POLICY IF EXISTS "Admins update loans" ON public.loans;
CREATE POLICY "Admins update loans" ON public.loans FOR UPDATE TO authenticated USING (has_role(auth.uid(),'admin'));
DROP POLICY IF EXISTS "Admins delete loans" ON public.loans;
CREATE POLICY "Admins delete loans" ON public.loans FOR DELETE TO authenticated USING (has_role(auth.uid(),'admin'));
DROP TRIGGER IF EXISTS trg_loans_updated ON public.loans;
CREATE TRIGGER trg_loans_updated BEFORE UPDATE ON public.loans FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
CREATE INDEX IF NOT EXISTS idx_loans_tenant ON public.loans(tenant_id);
CREATE INDEX IF NOT EXISTS idx_loans_status ON public.loans(status);

-- LOAN PAYMENTS (EMI installments)
CREATE TABLE IF NOT EXISTS public.loan_payments (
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
DROP POLICY IF EXISTS "Admins view all loan pay" ON public.loan_payments;
CREATE POLICY "Admins view all loan pay" ON public.loan_payments FOR SELECT TO authenticated USING (has_role(auth.uid(),'admin'));
DROP POLICY IF EXISTS "Tenants view own loan pay" ON public.loan_payments;
CREATE POLICY "Tenants view own loan pay" ON public.loan_payments FOR SELECT TO authenticated USING (auth.uid() = tenant_id);
DROP POLICY IF EXISTS "Admins insert loan pay" ON public.loan_payments;
CREATE POLICY "Admins insert loan pay" ON public.loan_payments FOR INSERT TO authenticated WITH CHECK (has_role(auth.uid(),'admin'));
DROP POLICY IF EXISTS "Admins update loan pay" ON public.loan_payments;
CREATE POLICY "Admins update loan pay" ON public.loan_payments FOR UPDATE TO authenticated USING (has_role(auth.uid(),'admin'));
DROP POLICY IF EXISTS "Admins delete loan pay" ON public.loan_payments;
CREATE POLICY "Admins delete loan pay" ON public.loan_payments FOR DELETE TO authenticated USING (has_role(auth.uid(),'admin'));
DROP TRIGGER IF EXISTS trg_loanpay_updated ON public.loan_payments;
CREATE TRIGGER trg_loanpay_updated BEFORE UPDATE ON public.loan_payments FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
CREATE INDEX IF NOT EXISTS idx_loanpay_loan ON public.loan_payments(loan_id);
CREATE INDEX IF NOT EXISTS idx_loanpay_tenant ON public.loan_payments(tenant_id);
CREATE INDEX IF NOT EXISTS idx_loanpay_status ON public.loan_payments(status);


-- ==========================================
-- START: 20260716140817_470c7f53-db2a-4fb0-bf67-025132ce5931.sql
-- ==========================================

-- documents metadata table
CREATE TABLE IF NOT EXISTS public.documents (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  uploaded_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  title text NOT NULL,
  category text NOT NULL DEFAULT 'other',
  storage_path text NOT NULL,
  mime_type text,
  size_bytes bigint,
  notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.documents TO authenticated;
GRANT ALL ON public.documents TO service_role;
ALTER TABLE public.documents ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Admins view all docs" ON public.documents;
CREATE POLICY "Admins view all docs" ON public.documents FOR SELECT TO authenticated USING (has_role(auth.uid(),'admin'));
DROP POLICY IF EXISTS "Tenants view own docs" ON public.documents;
CREATE POLICY "Tenants view own docs" ON public.documents FOR SELECT TO authenticated USING (auth.uid() = tenant_id);
DROP POLICY IF EXISTS "Admins insert docs" ON public.documents;
CREATE POLICY "Admins insert docs" ON public.documents FOR INSERT TO authenticated WITH CHECK (has_role(auth.uid(),'admin'));
DROP POLICY IF EXISTS "Admins update docs" ON public.documents;
CREATE POLICY "Admins update docs" ON public.documents FOR UPDATE TO authenticated USING (has_role(auth.uid(),'admin'));
DROP POLICY IF EXISTS "Admins delete docs" ON public.documents;
CREATE POLICY "Admins delete docs" ON public.documents FOR DELETE TO authenticated USING (has_role(auth.uid(),'admin'));
DROP TRIGGER IF EXISTS trg_docs_updated ON public.documents;
CREATE TRIGGER trg_docs_updated BEFORE UPDATE ON public.documents FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
CREATE INDEX IF NOT EXISTS idx_docs_tenant ON public.documents(tenant_id);

-- storage.objects policies for tenant-documents bucket
-- convention: path is "<tenant_id>/<filename>"
DROP POLICY IF EXISTS "Admins read all tenant docs" ON storage.objects;
CREATE POLICY "Admins read all tenant docs" ON storage.objects FOR SELECT TO authenticated
  USING (bucket_id = 'tenant-documents' AND has_role(auth.uid(),'admin'));
DROP POLICY IF EXISTS "Tenants read own storage docs" ON storage.objects;
CREATE POLICY "Tenants read own storage docs" ON storage.objects FOR SELECT TO authenticated
  USING (bucket_id = 'tenant-documents' AND auth.uid()::text = (storage.foldername(name))[1]);
DROP POLICY IF EXISTS "Admins upload tenant docs" ON storage.objects;
CREATE POLICY "Admins upload tenant docs" ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'tenant-documents' AND has_role(auth.uid(),'admin'));
DROP POLICY IF EXISTS "Admins update tenant docs" ON storage.objects;
CREATE POLICY "Admins update tenant docs" ON storage.objects FOR UPDATE TO authenticated
  USING (bucket_id = 'tenant-documents' AND has_role(auth.uid(),'admin'));
DROP POLICY IF EXISTS "Admins delete tenant docs" ON storage.objects;
CREATE POLICY "Admins delete tenant docs" ON storage.objects FOR DELETE TO authenticated
  USING (bucket_id = 'tenant-documents' AND has_role(auth.uid(),'admin'));

-- ==========================================
-- START: 20260716150615_68ec455d-e111-483e-931e-d32589a8b7c7.sql
-- ==========================================


DO $ENUM$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'loan_application_status') THEN
    CREATE TYPE public.loan_application_status AS ENUM ('pending', 'approved', 'rejected', 'cancelled');
  END IF;
END $ENUM$;

CREATE TABLE IF NOT EXISTS public.loan_applications (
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

DROP POLICY IF EXISTS "Tenants view own applications" ON public.loan_applications;
CREATE POLICY "Tenants view own applications"
  ON public.loan_applications FOR SELECT
  USING (auth.uid() = tenant_id);

DROP POLICY IF EXISTS "Tenants create own applications" ON public.loan_applications;
CREATE POLICY "Tenants create own applications"
  ON public.loan_applications FOR INSERT
  WITH CHECK (auth.uid() = tenant_id AND status = 'pending');

DROP POLICY IF EXISTS "Tenants cancel own pending applications" ON public.loan_applications;
CREATE POLICY "Tenants cancel own pending applications"
  ON public.loan_applications FOR UPDATE
  USING (auth.uid() = tenant_id AND status = 'pending')
  WITH CHECK (auth.uid() = tenant_id AND status IN ('pending','cancelled'));

DROP POLICY IF EXISTS "Admins view all applications" ON public.loan_applications;
CREATE POLICY "Admins view all applications"
  ON public.loan_applications FOR SELECT
  USING (public.has_role(auth.uid(), 'admin'));

DROP POLICY IF EXISTS "Admins update applications" ON public.loan_applications;
CREATE POLICY "Admins update applications"
  ON public.loan_applications FOR UPDATE
  USING (public.has_role(auth.uid(), 'admin'));

DROP POLICY IF EXISTS "Admins delete applications" ON public.loan_applications;
CREATE POLICY "Admins delete applications"
  ON public.loan_applications FOR DELETE
  USING (public.has_role(auth.uid(), 'admin'));

DROP TRIGGER IF EXISTS trg_loan_applications_updated_at ON public.loan_applications;
CREATE TRIGGER trg_loan_applications_updated_at
  BEFORE UPDATE ON public.loan_applications
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE INDEX IF NOT EXISTS idx_loan_applications_tenant ON public.loan_applications(tenant_id);
CREATE INDEX IF NOT EXISTS idx_loan_applications_status ON public.loan_applications(status);


-- ==========================================
-- START: 20260716151050_633ff190-f62c-40c4-b6a1-6d2f625d76d6.sql
-- ==========================================


-- Allow tenants to upload files into their own folder within tenant-documents bucket
DROP POLICY IF EXISTS "Tenants upload own storage docs" ON storage.objects;
CREATE POLICY "Tenants upload own storage docs"
  ON storage.objects FOR INSERT
  WITH CHECK (
    bucket_id = 'tenant-documents'
    AND (auth.uid())::text = (storage.foldername(name))[1]
  );

DROP POLICY IF EXISTS "Tenants delete own storage docs" ON storage.objects;
CREATE POLICY "Tenants delete own storage docs"
  ON storage.objects FOR DELETE
  USING (
    bucket_id = 'tenant-documents'
    AND (auth.uid())::text = (storage.foldername(name))[1]
  );

-- Allow tenants to create document records for themselves
DROP POLICY IF EXISTS "Tenants insert own docs" ON public.documents;
CREATE POLICY "Tenants insert own docs"
  ON public.documents FOR INSERT
  WITH CHECK (auth.uid() = tenant_id AND auth.uid() = uploaded_by);

-- Allow tenants to delete their own uploaded records (not admin-uploaded ones)
DROP POLICY IF EXISTS "Tenants delete own uploaded docs" ON public.documents;
CREATE POLICY "Tenants delete own uploaded docs"
  ON public.documents FOR DELETE
  USING (auth.uid() = tenant_id AND auth.uid() = uploaded_by);


-- ==========================================
-- START: 20260716153254_d5d9035b-dd91-44ed-b034-3adcf0703ce9.sql
-- ==========================================

CREATE TABLE IF NOT EXISTS public.phone_otps (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  phone text NOT NULL,
  code text NOT NULL,
  attempts integer NOT NULL DEFAULT 0,
  verified boolean NOT NULL DEFAULT false,
  expires_at timestamptz NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS phone_otps_user_id_idx ON public.phone_otps(user_id);

GRANT ALL ON public.phone_otps TO service_role;

ALTER TABLE public.phone_otps ENABLE ROW LEVEL SECURITY;
-- No policies: only accessible via service_role in server functions.

-- ==========================================
-- START: 20260716154555_35cd06df-0311-4873-848b-e8d77f065c1f.sql
-- ==========================================


CREATE TABLE IF NOT EXISTS public.app_settings (
  key text PRIMARY KEY,
  value jsonb NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now(),
  updated_by uuid REFERENCES auth.users(id) ON DELETE SET NULL
);

GRANT SELECT ON public.app_settings TO anon, authenticated;
GRANT ALL ON public.app_settings TO service_role;

ALTER TABLE public.app_settings ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "app_settings readable by all" ON public.app_settings;
CREATE POLICY "app_settings readable by all"
ON public.app_settings FOR SELECT
TO anon, authenticated
USING (true);

INSERT INTO public.app_settings (key, value) VALUES
  ('sms_signup_otp_enabled', 'true'::jsonb)
ON CONFLICT (key) DO NOTHING;


-- ==========================================
-- START: 20260716163807_c1c3246b-85a1-4855-889a-aaf5e7cda7a5.sql
-- ==========================================


-- KYC status enum
DO $ENUM$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'kyc_status') THEN
    CREATE TYPE public.kyc_status AS ENUM ('pending', 'verified', 'rejected');
  END IF;
END $ENUM$;

-- Extend profiles
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS nominee_name text,
  ADD COLUMN IF NOT EXISTS nominee_relation text,
  ADD COLUMN IF NOT EXISTS nominee_phone text,
  ADD COLUMN IF NOT EXISTS company_name text,
  ADD COLUMN IF NOT EXISTS office_address text,
  ADD COLUMN IF NOT EXISTS reference_person_name text,
  ADD COLUMN IF NOT EXISTS reference_person_phone text,
  ADD COLUMN IF NOT EXISTS reference_person_relation text,
  ADD COLUMN IF NOT EXISTS blacklisted boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS blacklist_notes text,
  ADD COLUMN IF NOT EXISTS previous_rental_history text,
  ADD COLUMN IF NOT EXISTS kyc_status public.kyc_status NOT NULL DEFAULT 'pending';

-- Family members table
CREATE TABLE IF NOT EXISTS public.tenant_family_members (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  name text NOT NULL,
  relation text,
  age int,
  phone text,
  notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.tenant_family_members TO authenticated;
GRANT ALL ON public.tenant_family_members TO service_role;

ALTER TABLE public.tenant_family_members ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Admins manage all family members" ON public.tenant_family_members;
CREATE POLICY "Admins manage all family members"
  ON public.tenant_family_members
  FOR ALL
  TO authenticated
  USING (public.has_role(auth.uid(), 'admin'))
  WITH CHECK (public.has_role(auth.uid(), 'admin'));

DROP POLICY IF EXISTS "Tenants view own family members" ON public.tenant_family_members;
CREATE POLICY "Tenants view own family members"
  ON public.tenant_family_members
  FOR SELECT
  TO authenticated
  USING (auth.uid() = tenant_id);

CREATE INDEX IF NOT EXISTS idx_tenant_family_members_tenant_id
  ON public.tenant_family_members(tenant_id);

DROP TRIGGER IF EXISTS update_tenant_family_members_updated_at ON public.tenant_family_members;
CREATE TRIGGER update_tenant_family_members_updated_at
  BEFORE UPDATE ON public.tenant_family_members
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();


-- ==========================================
-- START: 20260716165336_8fe92195-0733-46e2-b414-b33f228e8da0.sql
-- ==========================================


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


-- ==========================================
-- START: 20260716170025_6cc1b3d7-0a82-4e1a-9988-c5c020b1acf5.sql
-- ==========================================


CREATE TABLE IF NOT EXISTS public.deposit_transactions (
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

CREATE INDEX IF NOT EXISTS idx_deposit_tx_lease ON public.deposit_transactions(lease_id);
CREATE INDEX IF NOT EXISTS idx_deposit_tx_tenant ON public.deposit_transactions(tenant_id);
CREATE INDEX IF NOT EXISTS idx_deposit_tx_type ON public.deposit_transactions(transaction_type);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.deposit_transactions TO authenticated;
GRANT ALL ON public.deposit_transactions TO service_role;

ALTER TABLE public.deposit_transactions ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Admins view all deposit tx" ON public.deposit_transactions;
CREATE POLICY "Admins view all deposit tx" ON public.deposit_transactions
  FOR SELECT TO authenticated USING (has_role(auth.uid(), 'admin'::app_role));
DROP POLICY IF EXISTS "Admins insert deposit tx" ON public.deposit_transactions;
CREATE POLICY "Admins insert deposit tx" ON public.deposit_transactions
  FOR INSERT TO authenticated WITH CHECK (has_role(auth.uid(), 'admin'::app_role));
DROP POLICY IF EXISTS "Admins update deposit tx" ON public.deposit_transactions;
CREATE POLICY "Admins update deposit tx" ON public.deposit_transactions
  FOR UPDATE TO authenticated USING (has_role(auth.uid(), 'admin'::app_role));
DROP POLICY IF EXISTS "Admins delete deposit tx" ON public.deposit_transactions;
CREATE POLICY "Admins delete deposit tx" ON public.deposit_transactions
  FOR DELETE TO authenticated USING (has_role(auth.uid(), 'admin'::app_role));
DROP POLICY IF EXISTS "Tenants view own deposit tx" ON public.deposit_transactions;
CREATE POLICY "Tenants view own deposit tx" ON public.deposit_transactions
  FOR SELECT TO authenticated USING (auth.uid() = tenant_id);

DROP TRIGGER IF EXISTS trg_deposit_tx_updated ON public.deposit_transactions;
CREATE TRIGGER trg_deposit_tx_updated
  BEFORE UPDATE ON public.deposit_transactions
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- Seed existing security deposits as initial 'deposit' ledger entries
INSERT INTO public.deposit_transactions (lease_id, tenant_id, transaction_type, amount, transaction_date, reason)
SELECT id, tenant_id, 'deposit', security_deposit, start_date, 'Initial security deposit'
FROM public.leases
WHERE security_deposit > 0;


-- ==========================================
-- START: 20260731093327_636f4556-a491-4228-b9c4-d6f1a7359828.sql
-- ==========================================

ALTER TYPE public.app_role ADD VALUE IF NOT EXISTS 'buyer';

CREATE TABLE IF NOT EXISTS public.galas (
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
DROP POLICY IF EXISTS "Everyone auth can view galas" ON public.galas;
CREATE POLICY "Everyone auth can view galas" ON public.galas FOR SELECT TO authenticated USING (true);
DROP POLICY IF EXISTS "Admins insert galas" ON public.galas;
CREATE POLICY "Admins insert galas" ON public.galas FOR INSERT TO authenticated WITH CHECK (public.has_role(auth.uid(),'admin'));
DROP POLICY IF EXISTS "Admins update galas" ON public.galas;
CREATE POLICY "Admins update galas" ON public.galas FOR UPDATE TO authenticated USING (public.has_role(auth.uid(),'admin'));
DROP POLICY IF EXISTS "Admins delete galas" ON public.galas;
CREATE POLICY "Admins delete galas" ON public.galas FOR DELETE TO authenticated USING (public.has_role(auth.uid(),'admin'));

CREATE TABLE IF NOT EXISTS public.gala_sales (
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
CREATE INDEX IF NOT EXISTS idx_gala_sales_buyer ON public.gala_sales(buyer_id);
CREATE INDEX IF NOT EXISTS idx_gala_sales_gala ON public.gala_sales(gala_id);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.gala_sales TO authenticated;
GRANT ALL ON public.gala_sales TO service_role;
ALTER TABLE public.gala_sales ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Admins view all gala sales" ON public.gala_sales;
CREATE POLICY "Admins view all gala sales" ON public.gala_sales FOR SELECT TO authenticated USING (public.has_role(auth.uid(),'admin'));
DROP POLICY IF EXISTS "Buyers view own gala sales" ON public.gala_sales;
CREATE POLICY "Buyers view own gala sales" ON public.gala_sales FOR SELECT TO authenticated USING (auth.uid() = buyer_id);
DROP POLICY IF EXISTS "Admins insert gala sales" ON public.gala_sales;
CREATE POLICY "Admins insert gala sales" ON public.gala_sales FOR INSERT TO authenticated WITH CHECK (public.has_role(auth.uid(),'admin'));
DROP POLICY IF EXISTS "Admins update gala sales" ON public.gala_sales;
CREATE POLICY "Admins update gala sales" ON public.gala_sales FOR UPDATE TO authenticated USING (public.has_role(auth.uid(),'admin'));
DROP POLICY IF EXISTS "Admins delete gala sales" ON public.gala_sales;
CREATE POLICY "Admins delete gala sales" ON public.gala_sales FOR DELETE TO authenticated USING (public.has_role(auth.uid(),'admin'));

CREATE TABLE IF NOT EXISTS public.gala_deposit_transactions (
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
CREATE INDEX IF NOT EXISTS idx_gala_dep_sale ON public.gala_deposit_transactions(sale_id);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.gala_deposit_transactions TO authenticated;
GRANT ALL ON public.gala_deposit_transactions TO service_role;
ALTER TABLE public.gala_deposit_transactions ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Admins view all gala deposits" ON public.gala_deposit_transactions;
CREATE POLICY "Admins view all gala deposits" ON public.gala_deposit_transactions FOR SELECT TO authenticated USING (public.has_role(auth.uid(),'admin'));
DROP POLICY IF EXISTS "Buyers view own gala deposits" ON public.gala_deposit_transactions;
CREATE POLICY "Buyers view own gala deposits" ON public.gala_deposit_transactions FOR SELECT TO authenticated USING (auth.uid() = buyer_id);
DROP POLICY IF EXISTS "Admins insert gala deposits" ON public.gala_deposit_transactions;
CREATE POLICY "Admins insert gala deposits" ON public.gala_deposit_transactions FOR INSERT TO authenticated WITH CHECK (public.has_role(auth.uid(),'admin'));
DROP POLICY IF EXISTS "Admins update gala deposits" ON public.gala_deposit_transactions;
CREATE POLICY "Admins update gala deposits" ON public.gala_deposit_transactions FOR UPDATE TO authenticated USING (public.has_role(auth.uid(),'admin'));
DROP POLICY IF EXISTS "Admins delete gala deposits" ON public.gala_deposit_transactions;
CREATE POLICY "Admins delete gala deposits" ON public.gala_deposit_transactions FOR DELETE TO authenticated USING (public.has_role(auth.uid(),'admin'));

CREATE TABLE IF NOT EXISTS public.gala_loans (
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
CREATE INDEX IF NOT EXISTS idx_gala_loans_buyer ON public.gala_loans(buyer_id);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.gala_loans TO authenticated;
GRANT ALL ON public.gala_loans TO service_role;
ALTER TABLE public.gala_loans ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Admins view all gala loans" ON public.gala_loans;
CREATE POLICY "Admins view all gala loans" ON public.gala_loans FOR SELECT TO authenticated USING (public.has_role(auth.uid(),'admin'));
DROP POLICY IF EXISTS "Buyers view own gala loans" ON public.gala_loans;
CREATE POLICY "Buyers view own gala loans" ON public.gala_loans FOR SELECT TO authenticated USING (auth.uid() = buyer_id);
DROP POLICY IF EXISTS "Admins insert gala loans" ON public.gala_loans;
CREATE POLICY "Admins insert gala loans" ON public.gala_loans FOR INSERT TO authenticated WITH CHECK (public.has_role(auth.uid(),'admin'));
DROP POLICY IF EXISTS "Admins update gala loans" ON public.gala_loans;
CREATE POLICY "Admins update gala loans" ON public.gala_loans FOR UPDATE TO authenticated USING (public.has_role(auth.uid(),'admin'));
DROP POLICY IF EXISTS "Admins delete gala loans" ON public.gala_loans;
CREATE POLICY "Admins delete gala loans" ON public.gala_loans FOR DELETE TO authenticated USING (public.has_role(auth.uid(),'admin'));

CREATE TABLE IF NOT EXISTS public.gala_loan_payments (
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
CREATE INDEX IF NOT EXISTS idx_gala_loan_pay_loan ON public.gala_loan_payments(loan_id);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.gala_loan_payments TO authenticated;
GRANT ALL ON public.gala_loan_payments TO service_role;
ALTER TABLE public.gala_loan_payments ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Admins view all gala loan pay" ON public.gala_loan_payments;
CREATE POLICY "Admins view all gala loan pay" ON public.gala_loan_payments FOR SELECT TO authenticated USING (public.has_role(auth.uid(),'admin'));
DROP POLICY IF EXISTS "Buyers view own gala loan pay" ON public.gala_loan_payments;
CREATE POLICY "Buyers view own gala loan pay" ON public.gala_loan_payments FOR SELECT TO authenticated USING (auth.uid() = buyer_id);
DROP POLICY IF EXISTS "Admins insert gala loan pay" ON public.gala_loan_payments;
CREATE POLICY "Admins insert gala loan pay" ON public.gala_loan_payments FOR INSERT TO authenticated WITH CHECK (public.has_role(auth.uid(),'admin'));
DROP POLICY IF EXISTS "Admins update gala loan pay" ON public.gala_loan_payments;
CREATE POLICY "Admins update gala loan pay" ON public.gala_loan_payments FOR UPDATE TO authenticated USING (public.has_role(auth.uid(),'admin'));
DROP POLICY IF EXISTS "Admins delete gala loan pay" ON public.gala_loan_payments;
CREATE POLICY "Admins delete gala loan pay" ON public.gala_loan_payments FOR DELETE TO authenticated USING (public.has_role(auth.uid(),'admin'));

DROP TRIGGER IF EXISTS update_galas_updated_at ON public.galas;
CREATE TRIGGER update_galas_updated_at BEFORE UPDATE ON public.galas FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
DROP TRIGGER IF EXISTS update_gala_sales_updated_at ON public.gala_sales;
CREATE TRIGGER update_gala_sales_updated_at BEFORE UPDATE ON public.gala_sales FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
DROP TRIGGER IF EXISTS update_gala_dep_updated_at ON public.gala_deposit_transactions;
CREATE TRIGGER update_gala_dep_updated_at BEFORE UPDATE ON public.gala_deposit_transactions FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
DROP TRIGGER IF EXISTS update_gala_loans_updated_at ON public.gala_loans;
CREATE TRIGGER update_gala_loans_updated_at BEFORE UPDATE ON public.gala_loans FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
DROP TRIGGER IF EXISTS update_gala_loan_pay_updated_at ON public.gala_loan_payments;
CREATE TRIGGER update_gala_loan_pay_updated_at BEFORE UPDATE ON public.gala_loan_payments FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- ==========================================
-- START: 20260731094627_b626d9ac-223e-4e48-b0a5-5daf2a22672c.sql
-- ==========================================

DROP POLICY IF EXISTS "Anyone can read site assets" ON storage.objects;
CREATE POLICY "Anyone can read site assets" ON storage.objects FOR SELECT TO anon, authenticated USING (bucket_id = 'site-assets');
DROP POLICY IF EXISTS "Admins upload site assets" ON storage.objects;
CREATE POLICY "Admins upload site assets" ON storage.objects FOR INSERT TO authenticated WITH CHECK (bucket_id = 'site-assets' AND public.has_role(auth.uid(),'admin'));
DROP POLICY IF EXISTS "Admins update site assets" ON storage.objects;
CREATE POLICY "Admins update site assets" ON storage.objects FOR UPDATE TO authenticated USING (bucket_id = 'site-assets' AND public.has_role(auth.uid(),'admin'));
DROP POLICY IF EXISTS "Admins delete site assets" ON storage.objects;
CREATE POLICY "Admins delete site assets" ON storage.objects FOR DELETE TO authenticated USING (bucket_id = 'site-assets' AND public.has_role(auth.uid(),'admin'));

-- ==========================================
-- START: 20260804022211_ac2071a1-a71c-44f3-b57f-e01e9c5fdd7a.sql
-- ==========================================


-- ============ PROPERTY TYPES ============
CREATE TABLE IF NOT EXISTS public.property_types (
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
DROP POLICY IF EXISTS "types readable by all" ON public.property_types;
CREATE POLICY "types readable by all" ON public.property_types FOR SELECT USING (true);
DROP POLICY IF EXISTS "types admin manage" ON public.property_types;
CREATE POLICY "types admin manage" ON public.property_types FOR ALL TO authenticated
  USING (public.has_role(auth.uid(),'admin')) WITH CHECK (public.has_role(auth.uid(),'admin'));

-- ============ PROPERTIES ============
CREATE TABLE IF NOT EXISTS public.properties (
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
CREATE INDEX IF NOT EXISTS idx_properties_status ON public.properties(status);
CREATE INDEX IF NOT EXISTS idx_properties_type ON public.properties(type_id);
CREATE INDEX IF NOT EXISTS idx_properties_building ON public.properties(building);
GRANT SELECT ON public.properties TO anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.properties TO authenticated;
GRANT ALL ON public.properties TO service_role;
ALTER TABLE public.properties ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "properties public read" ON public.properties;
CREATE POLICY "properties public read" ON public.properties FOR SELECT TO anon
  USING (is_public = true AND is_archived = false);
DROP POLICY IF EXISTS "properties auth read" ON public.properties;
CREATE POLICY "properties auth read" ON public.properties FOR SELECT TO authenticated USING (true);
DROP POLICY IF EXISTS "properties admin manage" ON public.properties;
CREATE POLICY "properties admin manage" ON public.properties FOR ALL TO authenticated
  USING (public.has_role(auth.uid(),'admin')) WITH CHECK (public.has_role(auth.uid(),'admin'));

-- ============ BOOKINGS ============
CREATE TABLE IF NOT EXISTS public.property_bookings (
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
CREATE INDEX IF NOT EXISTS idx_pbookings_buyer ON public.property_bookings(buyer_id);
CREATE INDEX IF NOT EXISTS idx_pbookings_property ON public.property_bookings(property_id);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.property_bookings TO authenticated;
GRANT ALL ON public.property_bookings TO service_role;
ALTER TABLE public.property_bookings ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "bookings admin all" ON public.property_bookings;
CREATE POLICY "bookings admin all" ON public.property_bookings FOR ALL TO authenticated
  USING (public.has_role(auth.uid(),'admin')) WITH CHECK (public.has_role(auth.uid(),'admin'));
DROP POLICY IF EXISTS "bookings own read" ON public.property_bookings;
CREATE POLICY "bookings own read" ON public.property_bookings FOR SELECT TO authenticated
  USING (buyer_id = auth.uid());
DROP POLICY IF EXISTS "bookings own create" ON public.property_bookings;
CREATE POLICY "bookings own create" ON public.property_bookings FOR INSERT TO authenticated
  WITH CHECK (buyer_id = auth.uid() AND status = 'pending');

-- ============ SALES ============
CREATE TABLE IF NOT EXISTS public.property_sales (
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
CREATE INDEX IF NOT EXISTS idx_psales_buyer ON public.property_sales(buyer_id);
CREATE INDEX IF NOT EXISTS idx_psales_property ON public.property_sales(property_id);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.property_sales TO authenticated;
GRANT ALL ON public.property_sales TO service_role;
ALTER TABLE public.property_sales ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "psales admin all" ON public.property_sales;
CREATE POLICY "psales admin all" ON public.property_sales FOR ALL TO authenticated
  USING (public.has_role(auth.uid(),'admin')) WITH CHECK (public.has_role(auth.uid(),'admin'));
DROP POLICY IF EXISTS "psales own read" ON public.property_sales;
CREATE POLICY "psales own read" ON public.property_sales FOR SELECT TO authenticated
  USING (buyer_id = auth.uid());

-- ============ INSTALLMENTS ============
CREATE TABLE IF NOT EXISTS public.property_installments (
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
CREATE INDEX IF NOT EXISTS idx_pinst_sale ON public.property_installments(sale_id);
CREATE INDEX IF NOT EXISTS idx_pinst_buyer ON public.property_installments(buyer_id);
CREATE INDEX IF NOT EXISTS idx_pinst_due ON public.property_installments(due_date);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.property_installments TO authenticated;
GRANT ALL ON public.property_installments TO service_role;
ALTER TABLE public.property_installments ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "pinst admin all" ON public.property_installments;
CREATE POLICY "pinst admin all" ON public.property_installments FOR ALL TO authenticated
  USING (public.has_role(auth.uid(),'admin')) WITH CHECK (public.has_role(auth.uid(),'admin'));
DROP POLICY IF EXISTS "pinst own read" ON public.property_installments;
CREATE POLICY "pinst own read" ON public.property_installments FOR SELECT TO authenticated
  USING (buyer_id = auth.uid());

-- ============ PAYMENTS ============
CREATE TABLE IF NOT EXISTS public.property_payments (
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
CREATE INDEX IF NOT EXISTS idx_ppay_sale ON public.property_payments(sale_id);
CREATE INDEX IF NOT EXISTS idx_ppay_buyer ON public.property_payments(buyer_id);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.property_payments TO authenticated;
GRANT ALL ON public.property_payments TO service_role;
ALTER TABLE public.property_payments ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "ppay admin all" ON public.property_payments;
CREATE POLICY "ppay admin all" ON public.property_payments FOR ALL TO authenticated
  USING (public.has_role(auth.uid(),'admin')) WITH CHECK (public.has_role(auth.uid(),'admin'));
DROP POLICY IF EXISTS "ppay own read" ON public.property_payments;
CREATE POLICY "ppay own read" ON public.property_payments FOR SELECT TO authenticated
  USING (buyer_id = auth.uid());

-- ============ LEDGER ============
CREATE TABLE IF NOT EXISTS public.property_ledger_entries (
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
CREATE INDEX IF NOT EXISTS idx_pledger_sale ON public.property_ledger_entries(sale_id);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.property_ledger_entries TO authenticated;
GRANT ALL ON public.property_ledger_entries TO service_role;
ALTER TABLE public.property_ledger_entries ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "pledger admin all" ON public.property_ledger_entries;
CREATE POLICY "pledger admin all" ON public.property_ledger_entries FOR ALL TO authenticated
  USING (public.has_role(auth.uid(),'admin')) WITH CHECK (public.has_role(auth.uid(),'admin'));
DROP POLICY IF EXISTS "pledger own read" ON public.property_ledger_entries;
CREATE POLICY "pledger own read" ON public.property_ledger_entries FOR SELECT TO authenticated
  USING (buyer_id = auth.uid());

-- ============ DOCUMENTS ============
CREATE TABLE IF NOT EXISTS public.property_documents (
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
CREATE INDEX IF NOT EXISTS idx_pdocs_owner ON public.property_documents(owner_id);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.property_documents TO authenticated;
GRANT ALL ON public.property_documents TO service_role;
ALTER TABLE public.property_documents ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "pdocs admin all" ON public.property_documents;
CREATE POLICY "pdocs admin all" ON public.property_documents FOR ALL TO authenticated
  USING (public.has_role(auth.uid(),'admin')) WITH CHECK (public.has_role(auth.uid(),'admin'));
DROP POLICY IF EXISTS "pdocs own read" ON public.property_documents;
CREATE POLICY "pdocs own read" ON public.property_documents FOR SELECT TO authenticated
  USING (owner_id = auth.uid());
DROP POLICY IF EXISTS "pdocs own insert" ON public.property_documents;
CREATE POLICY "pdocs own insert" ON public.property_documents FOR INSERT TO authenticated
  WITH CHECK (owner_id = auth.uid());
DROP POLICY IF EXISTS "pdocs own delete" ON public.property_documents;
CREATE POLICY "pdocs own delete" ON public.property_documents FOR DELETE TO authenticated
  USING (owner_id = auth.uid() AND status <> 'approved');

-- ============ NOTIFICATIONS ============
CREATE TABLE IF NOT EXISTS public.property_notifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  title text NOT NULL,
  body text,
  kind text NOT NULL DEFAULT 'info',
  link text,
  read_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_pnotif_user ON public.property_notifications(user_id);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.property_notifications TO authenticated;
GRANT ALL ON public.property_notifications TO service_role;
ALTER TABLE public.property_notifications ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "pnotif admin all" ON public.property_notifications;
CREATE POLICY "pnotif admin all" ON public.property_notifications FOR ALL TO authenticated
  USING (public.has_role(auth.uid(),'admin')) WITH CHECK (public.has_role(auth.uid(),'admin'));
DROP POLICY IF EXISTS "pnotif own read" ON public.property_notifications;
CREATE POLICY "pnotif own read" ON public.property_notifications FOR SELECT TO authenticated
  USING (user_id = auth.uid());
DROP POLICY IF EXISTS "pnotif own update" ON public.property_notifications;
CREATE POLICY "pnotif own update" ON public.property_notifications FOR UPDATE TO authenticated
  USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());

-- ============ AUDIT LOGS ============
CREATE TABLE IF NOT EXISTS public.property_audit_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_id uuid,
  action text NOT NULL,
  entity text NOT NULL,
  entity_id uuid,
  meta jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_paudit_entity ON public.property_audit_logs(entity, entity_id);
GRANT SELECT, INSERT ON public.property_audit_logs TO authenticated;
GRANT ALL ON public.property_audit_logs TO service_role;
ALTER TABLE public.property_audit_logs ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "paudit admin read" ON public.property_audit_logs;
CREATE POLICY "paudit admin read" ON public.property_audit_logs FOR SELECT TO authenticated
  USING (public.has_role(auth.uid(),'admin'));
DROP POLICY IF EXISTS "paudit insert" ON public.property_audit_logs;
CREATE POLICY "paudit insert" ON public.property_audit_logs FOR INSERT TO authenticated
  WITH CHECK (actor_id = auth.uid());

-- ============ updated_at triggers ============
DROP TRIGGER IF EXISTS trg_property_types_updated ON public.property_types;
CREATE TRIGGER trg_property_types_updated BEFORE UPDATE ON public.property_types
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
DROP TRIGGER IF EXISTS trg_properties_updated ON public.properties;
CREATE TRIGGER trg_properties_updated BEFORE UPDATE ON public.properties
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
DROP TRIGGER IF EXISTS trg_pbookings_updated ON public.property_bookings;
CREATE TRIGGER trg_pbookings_updated BEFORE UPDATE ON public.property_bookings
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
DROP TRIGGER IF EXISTS trg_psales_updated ON public.property_sales;
CREATE TRIGGER trg_psales_updated BEFORE UPDATE ON public.property_sales
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
DROP TRIGGER IF EXISTS trg_pinst_updated ON public.property_installments;
CREATE TRIGGER trg_pinst_updated BEFORE UPDATE ON public.property_installments
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
DROP TRIGGER IF EXISTS trg_ppay_updated ON public.property_payments;
CREATE TRIGGER trg_ppay_updated BEFORE UPDATE ON public.property_payments
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
DROP TRIGGER IF EXISTS trg_pdocs_updated ON public.property_documents;
CREATE TRIGGER trg_pdocs_updated BEFORE UPDATE ON public.property_documents
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();


-- ==========================================
-- START: 20260804022257_7dabb72c-0a13-46c6-a275-859c490bbc54.sql
-- ==========================================


-- property-media: admins manage, authenticated read
DROP POLICY IF EXISTS "pmedia read auth" ON storage.objects;
CREATE POLICY "pmedia read auth" ON storage.objects FOR SELECT TO authenticated
  USING (bucket_id = 'property-media');
DROP POLICY IF EXISTS "pmedia admin insert" ON storage.objects;
CREATE POLICY "pmedia admin insert" ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'property-media' AND public.has_role(auth.uid(),'admin'));
DROP POLICY IF EXISTS "pmedia admin update" ON storage.objects;
CREATE POLICY "pmedia admin update" ON storage.objects FOR UPDATE TO authenticated
  USING (bucket_id = 'property-media' AND public.has_role(auth.uid(),'admin'));
DROP POLICY IF EXISTS "pmedia admin delete" ON storage.objects;
CREATE POLICY "pmedia admin delete" ON storage.objects FOR DELETE TO authenticated
  USING (bucket_id = 'property-media' AND public.has_role(auth.uid(),'admin'));

-- property-documents: owner folder = first path segment is their uid
DROP POLICY IF EXISTS "pdocfiles owner read" ON storage.objects;
CREATE POLICY "pdocfiles owner read" ON storage.objects FOR SELECT TO authenticated
  USING (
    bucket_id = 'property-documents'
    AND (public.has_role(auth.uid(),'admin') OR (storage.foldername(name))[1] = auth.uid()::text)
  );
DROP POLICY IF EXISTS "pdocfiles owner insert" ON storage.objects;
CREATE POLICY "pdocfiles owner insert" ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'property-documents'
    AND (public.has_role(auth.uid(),'admin') OR (storage.foldername(name))[1] = auth.uid()::text)
  );
DROP POLICY IF EXISTS "pdocfiles owner delete" ON storage.objects;
CREATE POLICY "pdocfiles owner delete" ON storage.objects FOR DELETE TO authenticated
  USING (
    bucket_id = 'property-documents'
    AND (public.has_role(auth.uid(),'admin') OR (storage.foldername(name))[1] = auth.uid()::text)
  );


-- ==========================================
-- SUPABASE STORAGE BUCKETS & POLICIES
-- ==========================================


INSERT INTO storage.buckets (id, name, public)
VALUES 
  ('site-assets', 'site-assets', true),
  ('property-media', 'property-media', true),
  ('property-documents', 'property-documents', true),
  ('tenant-documents', 'tenant-documents', true)
ON CONFLICT (id) DO UPDATE SET public = true;

-- Storage Policies for site-assets
DROP POLICY IF EXISTS "Public Read Site Assets" ON storage.objects;
CREATE POLICY "Public Read Site Assets" ON storage.objects
  FOR SELECT TO public USING (bucket_id = 'site-assets');

DROP POLICY IF EXISTS "Authenticated Upload Site Assets" ON storage.objects;
CREATE POLICY "Authenticated Upload Site Assets" ON storage.objects
  FOR INSERT TO authenticated WITH CHECK (bucket_id = 'site-assets');

DROP POLICY IF EXISTS "Authenticated Delete Site Assets" ON storage.objects;
CREATE POLICY "Authenticated Delete Site Assets" ON storage.objects
  FOR DELETE TO authenticated USING (bucket_id = 'site-assets');

-- Storage Policies for property-media
DROP POLICY IF EXISTS "Public Read Property Media" ON storage.objects;
CREATE POLICY "Public Read Property Media" ON storage.objects
  FOR SELECT TO public USING (bucket_id = 'property-media');

DROP POLICY IF EXISTS "Authenticated Upload Property Media" ON storage.objects;
CREATE POLICY "Authenticated Upload Property Media" ON storage.objects
  FOR INSERT TO authenticated WITH CHECK (bucket_id = 'property-media');

DROP POLICY IF EXISTS "Authenticated Delete Property Media" ON storage.objects;
CREATE POLICY "Authenticated Delete Property Media" ON storage.objects
  FOR DELETE TO authenticated USING (bucket_id = 'property-media');

-- Storage Policies for property-documents
DROP POLICY IF EXISTS "Public Read Property Documents" ON storage.objects;
CREATE POLICY "Public Read Property Documents" ON storage.objects
  FOR SELECT TO public USING (bucket_id = 'property-documents');

DROP POLICY IF EXISTS "Authenticated Upload Property Documents" ON storage.objects;
CREATE POLICY "Authenticated Upload Property Documents" ON storage.objects
  FOR INSERT TO authenticated WITH CHECK (bucket_id = 'property-documents');

DROP POLICY IF EXISTS "Authenticated Delete Property Documents" ON storage.objects;
CREATE POLICY "Authenticated Delete Property Documents" ON storage.objects
  FOR DELETE TO authenticated USING (bucket_id = 'property-documents');

-- Storage Policies for tenant-documents
DROP POLICY IF EXISTS "Public Read Tenant Documents" ON storage.objects;
CREATE POLICY "Public Read Tenant Documents" ON storage.objects
  FOR SELECT TO public USING (bucket_id = 'tenant-documents');

DROP POLICY IF EXISTS "Authenticated Upload Tenant Documents" ON storage.objects;
CREATE POLICY "Authenticated Upload Tenant Documents" ON storage.objects
  FOR INSERT TO authenticated WITH CHECK (bucket_id = 'tenant-documents');

DROP POLICY IF EXISTS "Authenticated Delete Tenant Documents" ON storage.objects;
CREATE POLICY "Authenticated Delete Tenant Documents" ON storage.objects
  FOR DELETE TO authenticated USING (bucket_id = 'tenant-documents');
