
-- property-media: admins manage, authenticated read
CREATE POLICY "pmedia read auth" ON storage.objects FOR SELECT TO authenticated
  USING (bucket_id = 'property-media');
CREATE POLICY "pmedia admin insert" ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'property-media' AND public.has_role(auth.uid(),'admin'));
CREATE POLICY "pmedia admin update" ON storage.objects FOR UPDATE TO authenticated
  USING (bucket_id = 'property-media' AND public.has_role(auth.uid(),'admin'));
CREATE POLICY "pmedia admin delete" ON storage.objects FOR DELETE TO authenticated
  USING (bucket_id = 'property-media' AND public.has_role(auth.uid(),'admin'));

-- property-documents: owner folder = first path segment is their uid
CREATE POLICY "pdocfiles owner read" ON storage.objects FOR SELECT TO authenticated
  USING (
    bucket_id = 'property-documents'
    AND (public.has_role(auth.uid(),'admin') OR (storage.foldername(name))[1] = auth.uid()::text)
  );
CREATE POLICY "pdocfiles owner insert" ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'property-documents'
    AND (public.has_role(auth.uid(),'admin') OR (storage.foldername(name))[1] = auth.uid()::text)
  );
CREATE POLICY "pdocfiles owner delete" ON storage.objects FOR DELETE TO authenticated
  USING (
    bucket_id = 'property-documents'
    AND (public.has_role(auth.uid(),'admin') OR (storage.foldername(name))[1] = auth.uid()::text)
  );
