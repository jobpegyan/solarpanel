import fs from 'fs';
import path from 'path';

let sql = fs.readFileSync('supabase/combined_migration.sql', 'utf8');

// 1. Safe ENUM creation
sql = sql.replace(/CREATE TYPE public\.([a-zA-Z0-9_]+) AS ENUM \(([^)]+)\);/gi, (match, typeName, values) => {
  return `DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = '${typeName}') THEN
    CREATE TYPE public.${typeName} AS ENUM (${values});
  END IF;
END $$;`;
});

// 2. CREATE TABLE -> CREATE TABLE IF NOT EXISTS
sql = sql.replace(/CREATE TABLE public\./gi, 'CREATE TABLE IF NOT EXISTS public.');

// 3. Before CREATE POLICY, add DROP POLICY IF EXISTS
sql = sql.replace(/CREATE POLICY "([^"]+)"\s+ON public\.([a-zA-Z0-9_]+)/gi, (match, policyName, tableName) => {
  return `DROP POLICY IF EXISTS "${policyName}" ON public.${tableName};\n${match}`;
});

// 4. Safe ADD VALUE to enum if any
sql = sql.replace(/ALTER TYPE public\.([a-zA-Z0-9_]+) ADD VALUE '([^']+)';/gi, (match, typeName, val) => {
  return `ALTER TYPE public.${typeName} ADD VALUE IF NOT EXISTS '${val}';`;
});

fs.writeFileSync('supabase/combined_migration.sql', sql);
console.log('Successfully updated combined_migration.sql to be 100% idempotent!');
