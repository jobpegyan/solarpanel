
-- KYC status enum
DO $$ BEGIN
  CREATE TYPE public.kyc_status AS ENUM ('pending', 'verified', 'rejected');
EXCEPTION WHEN duplicate_object THEN null; END $$;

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

CREATE POLICY "Admins manage all family members"
  ON public.tenant_family_members
  FOR ALL
  TO authenticated
  USING (public.has_role(auth.uid(), 'admin'))
  WITH CHECK (public.has_role(auth.uid(), 'admin'));

CREATE POLICY "Tenants view own family members"
  ON public.tenant_family_members
  FOR SELECT
  TO authenticated
  USING (auth.uid() = tenant_id);

CREATE INDEX IF NOT EXISTS idx_tenant_family_members_tenant_id
  ON public.tenant_family_members(tenant_id);

CREATE TRIGGER update_tenant_family_members_updated_at
  BEFORE UPDATE ON public.tenant_family_members
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
