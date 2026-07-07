
-- =====================================================================
-- SECURITY HARDENING (bucket privacy handled separately via storage tool)
-- =====================================================================

-- 1. Roles infrastructure ---------------------------------------------
DO $$ BEGIN
  CREATE TYPE public.app_role AS ENUM ('admin', 'worker');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

CREATE TABLE IF NOT EXISTS public.user_roles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid REFERENCES auth.users(id) ON DELETE CASCADE NOT NULL,
  role public.app_role NOT NULL,
  UNIQUE (user_id, role)
);

GRANT SELECT ON public.user_roles TO authenticated;
GRANT ALL    ON public.user_roles TO service_role;

ALTER TABLE public.user_roles ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users can read their own roles" ON public.user_roles;
CREATE POLICY "Users can read their own roles"
  ON public.user_roles FOR SELECT
  TO authenticated
  USING (user_id = auth.uid());

CREATE OR REPLACE FUNCTION public.has_role(_user_id uuid, _role public.app_role)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.user_roles WHERE user_id = _user_id AND role = _role
  )
$$;

REVOKE ALL   ON FUNCTION public.has_role(uuid, public.app_role) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.has_role(uuid, public.app_role) TO authenticated, service_role;

-- 2. Link workers to auth.users ---------------------------------------
ALTER TABLE public.workers
  ADD COLUMN IF NOT EXISTS auth_user_id uuid REFERENCES auth.users(id) ON DELETE SET NULL;
CREATE INDEX IF NOT EXISTS idx_workers_auth_user_id ON public.workers(auth_user_id);

-- 3. Drop legacy password functions & column (Supabase Auth owns passwords now)
DROP FUNCTION IF EXISTS public.verify_worker_password(uuid, text);
DROP FUNCTION IF EXISTS public.set_worker_password(uuid, text);
DROP FUNCTION IF EXISTS public.verify_admin_password(text);
ALTER TABLE public.workers DROP COLUMN IF EXISTS password_hash;

-- 4. WORKERS ----------------------------------------------------------
DROP POLICY IF EXISTS "Allow all delete on workers" ON public.workers;
DROP POLICY IF EXISTS "Allow all insert on workers" ON public.workers;
DROP POLICY IF EXISTS "Allow all select on workers" ON public.workers;
DROP POLICY IF EXISTS "Allow all update on workers" ON public.workers;

CREATE POLICY "Public read of worker directory"
  ON public.workers FOR SELECT
  USING (true);

CREATE POLICY "Admins insert workers"
  ON public.workers FOR INSERT TO authenticated
  WITH CHECK (public.has_role(auth.uid(), 'admin'));

CREATE POLICY "Admins update workers"
  ON public.workers FOR UPDATE TO authenticated
  USING (public.has_role(auth.uid(), 'admin'))
  WITH CHECK (public.has_role(auth.uid(), 'admin'));

CREATE POLICY "Admins delete workers"
  ON public.workers FOR DELETE TO authenticated
  USING (public.has_role(auth.uid(), 'admin'));

REVOKE ALL ON public.workers FROM anon;
GRANT SELECT ON public.workers TO anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.workers TO authenticated;
GRANT ALL ON public.workers TO service_role;

-- 5. CHANTIERS --------------------------------------------------------
DROP POLICY IF EXISTS "Allow all delete on chantiers" ON public.chantiers;
DROP POLICY IF EXISTS "Allow all insert on chantiers" ON public.chantiers;
DROP POLICY IF EXISTS "Allow all select on chantiers" ON public.chantiers;
DROP POLICY IF EXISTS "Allow all update on chantiers" ON public.chantiers;

CREATE POLICY "Authenticated read chantiers"
  ON public.chantiers FOR SELECT TO authenticated USING (true);

CREATE POLICY "Admins insert chantiers"
  ON public.chantiers FOR INSERT TO authenticated
  WITH CHECK (public.has_role(auth.uid(), 'admin'));

CREATE POLICY "Admins update chantiers"
  ON public.chantiers FOR UPDATE TO authenticated
  USING (public.has_role(auth.uid(), 'admin'))
  WITH CHECK (public.has_role(auth.uid(), 'admin'));

CREATE POLICY "Admins delete chantiers"
  ON public.chantiers FOR DELETE TO authenticated
  USING (public.has_role(auth.uid(), 'admin'));

REVOKE ALL ON public.chantiers FROM anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.chantiers TO authenticated;
GRANT ALL ON public.chantiers TO service_role;

-- 6. ATTENDANCE -------------------------------------------------------
DROP POLICY IF EXISTS "Allow all delete on attendance" ON public.attendance;
DROP POLICY IF EXISTS "Allow all insert on attendance" ON public.attendance;
DROP POLICY IF EXISTS "Allow all select on attendance" ON public.attendance;
DROP POLICY IF EXISTS "Allow all update on attendance" ON public.attendance;

CREATE POLICY "Workers see own attendance, admins all"
  ON public.attendance FOR SELECT TO authenticated
  USING (
    public.has_role(auth.uid(), 'admin')
    OR worker_id IN (SELECT id FROM public.workers WHERE auth_user_id = auth.uid())
  );

CREATE POLICY "Workers log own attendance, admins any"
  ON public.attendance FOR INSERT TO authenticated
  WITH CHECK (
    public.has_role(auth.uid(), 'admin')
    OR worker_id IN (SELECT id FROM public.workers WHERE auth_user_id = auth.uid())
  );

CREATE POLICY "Admins update attendance"
  ON public.attendance FOR UPDATE TO authenticated
  USING (public.has_role(auth.uid(), 'admin'))
  WITH CHECK (public.has_role(auth.uid(), 'admin'));

CREATE POLICY "Admins delete attendance"
  ON public.attendance FOR DELETE TO authenticated
  USING (public.has_role(auth.uid(), 'admin'));

REVOKE ALL ON public.attendance FROM anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.attendance TO authenticated;
GRANT ALL ON public.attendance TO service_role;

-- 7. SALARY_PAYMENTS --------------------------------------------------
DROP POLICY IF EXISTS "Allow all delete on salary_payments" ON public.salary_payments;
DROP POLICY IF EXISTS "Allow all insert on salary_payments" ON public.salary_payments;
DROP POLICY IF EXISTS "Allow all select on salary_payments" ON public.salary_payments;
DROP POLICY IF EXISTS "Allow all update on salary_payments" ON public.salary_payments;

CREATE POLICY "Workers see own payments, admins all"
  ON public.salary_payments FOR SELECT TO authenticated
  USING (
    public.has_role(auth.uid(), 'admin')
    OR worker_id IN (SELECT id FROM public.workers WHERE auth_user_id = auth.uid())
  );

CREATE POLICY "Admins insert payments"
  ON public.salary_payments FOR INSERT TO authenticated
  WITH CHECK (public.has_role(auth.uid(), 'admin'));

CREATE POLICY "Admins update payments"
  ON public.salary_payments FOR UPDATE TO authenticated
  USING (public.has_role(auth.uid(), 'admin'))
  WITH CHECK (public.has_role(auth.uid(), 'admin'));

CREATE POLICY "Admins delete payments"
  ON public.salary_payments FOR DELETE TO authenticated
  USING (public.has_role(auth.uid(), 'admin'));

REVOKE ALL ON public.salary_payments FROM anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.salary_payments TO authenticated;
GRANT ALL ON public.salary_payments TO service_role;

-- 8. VACATION_REQUESTS -----------------------------------------------
DROP POLICY IF EXISTS "Allow all delete on vacation_requests" ON public.vacation_requests;
DROP POLICY IF EXISTS "Allow all insert on vacation_requests" ON public.vacation_requests;
DROP POLICY IF EXISTS "Allow all select on vacation_requests" ON public.vacation_requests;
DROP POLICY IF EXISTS "Allow all update on vacation_requests" ON public.vacation_requests;

CREATE POLICY "Workers see own vacations, admins all"
  ON public.vacation_requests FOR SELECT TO authenticated
  USING (
    public.has_role(auth.uid(), 'admin')
    OR worker_id IN (SELECT id FROM public.workers WHERE auth_user_id = auth.uid())
  );

CREATE POLICY "Workers request own vacations, admins any"
  ON public.vacation_requests FOR INSERT TO authenticated
  WITH CHECK (
    public.has_role(auth.uid(), 'admin')
    OR worker_id IN (SELECT id FROM public.workers WHERE auth_user_id = auth.uid())
  );

CREATE POLICY "Admins update vacations"
  ON public.vacation_requests FOR UPDATE TO authenticated
  USING (public.has_role(auth.uid(), 'admin'))
  WITH CHECK (public.has_role(auth.uid(), 'admin'));

CREATE POLICY "Admins delete vacations"
  ON public.vacation_requests FOR DELETE TO authenticated
  USING (public.has_role(auth.uid(), 'admin'));

REVOKE ALL ON public.vacation_requests FROM anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.vacation_requests TO authenticated;
GRANT ALL ON public.vacation_requests TO service_role;

-- 9. SITE_MESSAGES ----------------------------------------------------
DROP POLICY IF EXISTS "Allow all delete on site_messages" ON public.site_messages;
DROP POLICY IF EXISTS "Allow all insert on site_messages" ON public.site_messages;
DROP POLICY IF EXISTS "Allow all select on site_messages" ON public.site_messages;
DROP POLICY IF EXISTS "Allow all update on site_messages" ON public.site_messages;

CREATE POLICY "Authenticated read site_messages"
  ON public.site_messages FOR SELECT TO authenticated USING (true);

CREATE POLICY "Workers post own messages, admins any"
  ON public.site_messages FOR INSERT TO authenticated
  WITH CHECK (
    public.has_role(auth.uid(), 'admin')
    OR worker_id IN (SELECT id FROM public.workers WHERE auth_user_id = auth.uid())
  );

CREATE POLICY "Admins update site_messages"
  ON public.site_messages FOR UPDATE TO authenticated
  USING (public.has_role(auth.uid(), 'admin'))
  WITH CHECK (public.has_role(auth.uid(), 'admin'));

CREATE POLICY "Admins delete site_messages"
  ON public.site_messages FOR DELETE TO authenticated
  USING (public.has_role(auth.uid(), 'admin'));

REVOKE ALL ON public.site_messages FROM anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.site_messages TO authenticated;
GRANT ALL ON public.site_messages TO service_role;

-- 10. SITE_PHOTOS -----------------------------------------------------
DROP POLICY IF EXISTS "Allow all delete on site_photos" ON public.site_photos;
DROP POLICY IF EXISTS "Allow all insert on site_photos" ON public.site_photos;
DROP POLICY IF EXISTS "Allow all select on site_photos" ON public.site_photos;
DROP POLICY IF EXISTS "Allow all update on site_photos" ON public.site_photos;

CREATE POLICY "Authenticated read site_photos"
  ON public.site_photos FOR SELECT TO authenticated USING (true);

CREATE POLICY "Workers post own photos, admins any"
  ON public.site_photos FOR INSERT TO authenticated
  WITH CHECK (
    public.has_role(auth.uid(), 'admin')
    OR worker_id IN (SELECT id FROM public.workers WHERE auth_user_id = auth.uid())
  );

CREATE POLICY "Admins update site_photos"
  ON public.site_photos FOR UPDATE TO authenticated
  USING (public.has_role(auth.uid(), 'admin'))
  WITH CHECK (public.has_role(auth.uid(), 'admin'));

CREATE POLICY "Admins delete site_photos"
  ON public.site_photos FOR DELETE TO authenticated
  USING (public.has_role(auth.uid(), 'admin'));

REVOKE ALL ON public.site_photos FROM anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.site_photos TO authenticated;
GRANT ALL ON public.site_photos TO service_role;

-- 11. WORKER_RATES ----------------------------------------------------
DROP POLICY IF EXISTS "Allow all delete on worker_rates" ON public.worker_rates;
DROP POLICY IF EXISTS "Allow all insert on worker_rates" ON public.worker_rates;
DROP POLICY IF EXISTS "Allow all select on worker_rates" ON public.worker_rates;
DROP POLICY IF EXISTS "Allow all update on worker_rates" ON public.worker_rates;

CREATE POLICY "Workers see own rate, admins all"
  ON public.worker_rates FOR SELECT TO authenticated
  USING (
    public.has_role(auth.uid(), 'admin')
    OR worker_id IN (SELECT id FROM public.workers WHERE auth_user_id = auth.uid())
  );

CREATE POLICY "Admins insert worker_rates"
  ON public.worker_rates FOR INSERT TO authenticated
  WITH CHECK (public.has_role(auth.uid(), 'admin'));

CREATE POLICY "Admins update worker_rates"
  ON public.worker_rates FOR UPDATE TO authenticated
  USING (public.has_role(auth.uid(), 'admin'))
  WITH CHECK (public.has_role(auth.uid(), 'admin'));

CREATE POLICY "Admins delete worker_rates"
  ON public.worker_rates FOR DELETE TO authenticated
  USING (public.has_role(auth.uid(), 'admin'));

REVOKE ALL ON public.worker_rates FROM anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.worker_rates TO authenticated;
GRANT ALL ON public.worker_rates TO service_role;

-- 12. APP_SETTINGS ----------------------------------------------------
DROP POLICY IF EXISTS "Allow all delete on app_settings" ON public.app_settings;
DROP POLICY IF EXISTS "Allow all insert on app_settings" ON public.app_settings;
DROP POLICY IF EXISTS "Allow all select on app_settings" ON public.app_settings;
DROP POLICY IF EXISTS "Allow all update on app_settings" ON public.app_settings;

CREATE POLICY "Authenticated read app_settings"
  ON public.app_settings FOR SELECT TO authenticated USING (true);

CREATE POLICY "Admins insert app_settings"
  ON public.app_settings FOR INSERT TO authenticated
  WITH CHECK (public.has_role(auth.uid(), 'admin'));

CREATE POLICY "Admins update app_settings"
  ON public.app_settings FOR UPDATE TO authenticated
  USING (public.has_role(auth.uid(), 'admin'))
  WITH CHECK (public.has_role(auth.uid(), 'admin'));

CREATE POLICY "Admins delete app_settings"
  ON public.app_settings FOR DELETE TO authenticated
  USING (public.has_role(auth.uid(), 'admin'));

REVOKE ALL ON public.app_settings FROM anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.app_settings TO authenticated;
GRANT ALL ON public.app_settings TO service_role;

-- 13. Storage: site-photos bucket policies ----------------------------
DROP POLICY IF EXISTS "Anyone can upload site photos" ON storage.objects;
DROP POLICY IF EXISTS "Anyone can view site photos"   ON storage.objects;

CREATE POLICY "Authenticated can view site photos"
  ON storage.objects FOR SELECT TO authenticated
  USING (bucket_id = 'site-photos');

CREATE POLICY "Authenticated can upload site photos"
  ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'site-photos');

CREATE POLICY "Admins update site photo objects"
  ON storage.objects FOR UPDATE TO authenticated
  USING (bucket_id = 'site-photos' AND public.has_role(auth.uid(), 'admin'))
  WITH CHECK (bucket_id = 'site-photos' AND public.has_role(auth.uid(), 'admin'));

CREATE POLICY "Admins delete site photo objects"
  ON storage.objects FOR DELETE TO authenticated
  USING (bucket_id = 'site-photos' AND public.has_role(auth.uid(), 'admin'));
