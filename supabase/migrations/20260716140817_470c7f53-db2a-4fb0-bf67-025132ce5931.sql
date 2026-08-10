-- documents metadata table
CREATE TABLE public.documents (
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
CREATE POLICY "Admins view all docs" ON public.documents FOR SELECT TO authenticated USING (has_role(auth.uid(),'admin'));
CREATE POLICY "Tenants view own docs" ON public.documents FOR SELECT TO authenticated USING (auth.uid() = tenant_id);
CREATE POLICY "Admins insert docs" ON public.documents FOR INSERT TO authenticated WITH CHECK (has_role(auth.uid(),'admin'));
CREATE POLICY "Admins update docs" ON public.documents FOR UPDATE TO authenticated USING (has_role(auth.uid(),'admin'));
CREATE POLICY "Admins delete docs" ON public.documents FOR DELETE TO authenticated USING (has_role(auth.uid(),'admin'));
CREATE TRIGGER trg_docs_updated BEFORE UPDATE ON public.documents FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
CREATE INDEX idx_docs_tenant ON public.documents(tenant_id);

-- storage.objects policies for tenant-documents bucket
-- convention: path is "<tenant_id>/<filename>"
CREATE POLICY "Admins read all tenant docs" ON storage.objects FOR SELECT TO authenticated
  USING (bucket_id = 'tenant-documents' AND has_role(auth.uid(),'admin'));
CREATE POLICY "Tenants read own storage docs" ON storage.objects FOR SELECT TO authenticated
  USING (bucket_id = 'tenant-documents' AND auth.uid()::text = (storage.foldername(name))[1]);
CREATE POLICY "Admins upload tenant docs" ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'tenant-documents' AND has_role(auth.uid(),'admin'));
CREATE POLICY "Admins update tenant docs" ON storage.objects FOR UPDATE TO authenticated
  USING (bucket_id = 'tenant-documents' AND has_role(auth.uid(),'admin'));
CREATE POLICY "Admins delete tenant docs" ON storage.objects FOR DELETE TO authenticated
  USING (bucket_id = 'tenant-documents' AND has_role(auth.uid(),'admin'));