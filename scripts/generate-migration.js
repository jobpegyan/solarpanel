import fs from 'fs';
import path from 'path';

const dir = 'supabase/migrations';
const files = fs.readdirSync(dir).filter((f) => f.endsWith('.sql')).sort();

let combined = `-- COMBINED SUPABASE MIGRATION SCRIPT\n\n`;

for (const file of files) {
  combined += `-- ==========================================\n`;
  combined += `-- START: ${file}\n`;
  combined += `-- ==========================================\n\n`;

  let content = fs.readFileSync(path.join(dir, file), 'utf8');

  // Strip any existing DO $$ BEGIN ... CREATE TYPE ... EXCEPTION ... END $$; wrappers down to raw CREATE TYPE
  content = content.replace(
    /DO\s+\$\$\s*BEGIN\s+CREATE\s+TYPE\s+public\.([a-zA-Z0-9_]+)\s+AS\s+ENUM\s*\(([^)]+)\);\s*EXCEPTION\s+WHEN\s+duplicate_object\s+THEN\s+null;\s*END\s+\$\$;/gi,
    'CREATE TYPE public.$1 AS ENUM ($2);'
  );

  // Replace simple CREATE TYPE public.<name> AS ENUM (...)
  content = content.replace(
    /CREATE\s+TYPE\s+public\.([a-zA-Z0-9_]+)\s+AS\s+ENUM\s*\(([^)]+)\);/gi,
    (match, typeName, values) => {
      return `DO $ENUM$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = '${typeName}') THEN
    CREATE TYPE public.${typeName} AS ENUM (${values});
  END IF;
END $ENUM$;`;
    }
  );

  // CREATE TABLE -> CREATE TABLE IF NOT EXISTS
  content = content.replace(/CREATE\s+TABLE\s+public\./gi, 'CREATE TABLE IF NOT EXISTS public.');

  // Before CREATE POLICY on ANY table (public or storage), add DROP POLICY IF EXISTS
  content = content.replace(
    /CREATE\s+POLICY\s+"([^"]+)"\s+ON\s+([a-zA-Z0-9_\.]+)/gi,
    (match, policyName, tableFullName) => {
      return `DROP POLICY IF EXISTS "${policyName}" ON ${tableFullName};\n${match}`;
    }
  );

  // Safe ADD VALUE to enum if any
  content = content.replace(
    /ALTER\s+TYPE\s+public\.([a-zA-Z0-9_]+)\s+ADD\s+VALUE\s+'([^']+)';/gi,
    (match, typeName, val) => {
      return `ALTER TYPE public.${typeName} ADD VALUE IF NOT EXISTS '${val}';`;
    }
  );

  // Before CREATE TRIGGER, add DROP TRIGGER IF EXISTS
  content = content.replace(
    /CREATE\s+TRIGGER\s+([a-zA-Z0-9_]+)\s+([a-zA-Z0-9_\s]+)\s+ON\s+([a-zA-Z0-9_\.]+)/gi,
    (match, triggerName, timing, tableName) => {
      return `DROP TRIGGER IF EXISTS ${triggerName} ON ${tableName};\n${match}`;
    }
  );

  // CREATE INDEX -> CREATE INDEX IF NOT EXISTS
  content = content.replace(/CREATE\s+INDEX\s+(?!IF\s+NOT\s+EXISTS)/gi, 'CREATE INDEX IF NOT EXISTS ');
  content = content.replace(/CREATE\s+UNIQUE\s+INDEX\s+(?!IF\s+NOT\s+EXISTS)/gi, 'CREATE UNIQUE INDEX IF NOT EXISTS ');

  combined += content + '\n\n';
}

// Append Storage Buckets & Policies
combined += `-- ==========================================\n`;
combined += `-- SUPABASE STORAGE BUCKETS & POLICIES\n`;
combined += `-- ==========================================\n\n`;

combined += `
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
`;

fs.writeFileSync('supabase/combined_migration.sql', combined);
console.log('Successfully updated supabase/combined_migration.sql with site-assets bucket!');
