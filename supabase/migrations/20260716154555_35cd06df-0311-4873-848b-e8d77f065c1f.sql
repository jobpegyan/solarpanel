
CREATE TABLE public.app_settings (
  key text PRIMARY KEY,
  value jsonb NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now(),
  updated_by uuid REFERENCES auth.users(id) ON DELETE SET NULL
);

GRANT SELECT ON public.app_settings TO anon, authenticated;
GRANT ALL ON public.app_settings TO service_role;

ALTER TABLE public.app_settings ENABLE ROW LEVEL SECURITY;

CREATE POLICY "app_settings readable by all"
ON public.app_settings FOR SELECT
TO anon, authenticated
USING (true);

INSERT INTO public.app_settings (key, value) VALUES
  ('sms_signup_otp_enabled', 'true'::jsonb)
ON CONFLICT (key) DO NOTHING;
