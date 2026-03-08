
-- Enable pgcrypto for password hashing
CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- Add password and vacation config to workers
ALTER TABLE workers ADD COLUMN password_hash text;
ALTER TABLE workers ADD COLUMN vacation_days_allowed integer NOT NULL DEFAULT 25;

-- Vacation requests table
CREATE TABLE public.vacation_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  worker_id uuid NOT NULL REFERENCES public.workers(id) ON DELETE CASCADE,
  start_date date NOT NULL,
  end_date date NOT NULL,
  days_count integer NOT NULL,
  status text NOT NULL DEFAULT 'pending',
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.vacation_requests ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Allow all select on vacation_requests" ON public.vacation_requests FOR SELECT USING (true);
CREATE POLICY "Allow all insert on vacation_requests" ON public.vacation_requests FOR INSERT WITH CHECK (true);
CREATE POLICY "Allow all update on vacation_requests" ON public.vacation_requests FOR UPDATE USING (true) WITH CHECK (true);
CREATE POLICY "Allow all delete on vacation_requests" ON public.vacation_requests FOR DELETE USING (true);

-- Salary payments table
CREATE TABLE public.salary_payments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  worker_id uuid NOT NULL REFERENCES public.workers(id) ON DELETE CASCADE,
  amount numeric NOT NULL,
  payment_date date NOT NULL DEFAULT CURRENT_DATE,
  notes text,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.salary_payments ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Allow all select on salary_payments" ON public.salary_payments FOR SELECT USING (true);
CREATE POLICY "Allow all insert on salary_payments" ON public.salary_payments FOR INSERT WITH CHECK (true);
CREATE POLICY "Allow all update on salary_payments" ON public.salary_payments FOR UPDATE USING (true) WITH CHECK (true);
CREATE POLICY "Allow all delete on salary_payments" ON public.salary_payments FOR DELETE USING (true);

-- Grand deplacement on attendance
ALTER TABLE attendance ADD COLUMN is_grand_deplacement boolean NOT NULL DEFAULT false;

-- App settings table
CREATE TABLE public.app_settings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  key text UNIQUE NOT NULL,
  value text NOT NULL
);

ALTER TABLE public.app_settings ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Allow all select on app_settings" ON public.app_settings FOR SELECT USING (true);
CREATE POLICY "Allow all insert on app_settings" ON public.app_settings FOR INSERT WITH CHECK (true);
CREATE POLICY "Allow all update on app_settings" ON public.app_settings FOR UPDATE USING (true) WITH CHECK (true);
CREATE POLICY "Allow all delete on app_settings" ON public.app_settings FOR DELETE USING (true);

-- Default settings
INSERT INTO public.app_settings (key, value) VALUES ('grand_deplacement_daily_rate', '90');
INSERT INTO public.app_settings (key, value) VALUES ('admin_password', 'chantier2024!');

-- Password verification function
CREATE OR REPLACE FUNCTION public.verify_worker_password(p_worker_id uuid, p_password text)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  RETURN EXISTS (
    SELECT 1 FROM workers
    WHERE id = p_worker_id
    AND password_hash = crypt(p_password, password_hash)
  );
END;
$$;

-- Set worker password function
CREATE OR REPLACE FUNCTION public.set_worker_password(p_worker_id uuid, p_password text)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  UPDATE workers SET password_hash = crypt(p_password, gen_salt('bf'))
  WHERE id = p_worker_id;
END;
$$;

-- Verify admin password function
CREATE OR REPLACE FUNCTION public.verify_admin_password(p_password text)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  RETURN EXISTS (
    SELECT 1 FROM app_settings
    WHERE key = 'admin_password'
    AND value = p_password
  );
END;
$$;
