
-- Allow tenants to upload files into their own folder within tenant-documents bucket
CREATE POLICY "Tenants upload own storage docs"
  ON storage.objects FOR INSERT
  WITH CHECK (
    bucket_id = 'tenant-documents'
    AND (auth.uid())::text = (storage.foldername(name))[1]
  );

CREATE POLICY "Tenants delete own storage docs"
  ON storage.objects FOR DELETE
  USING (
    bucket_id = 'tenant-documents'
    AND (auth.uid())::text = (storage.foldername(name))[1]
  );

-- Allow tenants to create document records for themselves
CREATE POLICY "Tenants insert own docs"
  ON public.documents FOR INSERT
  WITH CHECK (auth.uid() = tenant_id AND auth.uid() = uploaded_by);

-- Allow tenants to delete their own uploaded records (not admin-uploaded ones)
CREATE POLICY "Tenants delete own uploaded docs"
  ON public.documents FOR DELETE
  USING (auth.uid() = tenant_id AND auth.uid() = uploaded_by);
