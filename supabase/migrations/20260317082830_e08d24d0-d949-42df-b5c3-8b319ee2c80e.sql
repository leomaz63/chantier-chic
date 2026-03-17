
CREATE EXTENSION IF NOT EXISTS pgcrypto WITH SCHEMA extensions;

-- Recreate set_worker_password using extensions.gen_salt
CREATE OR REPLACE FUNCTION public.set_worker_password(p_worker_id uuid, p_password text)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
BEGIN
  UPDATE workers SET password_hash = extensions.crypt(p_password, extensions.gen_salt('bf'))
  WHERE id = p_worker_id;
END;
$$;

-- Recreate verify_worker_password using extensions.crypt
CREATE OR REPLACE FUNCTION public.verify_worker_password(p_worker_id uuid, p_password text)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
BEGIN
  RETURN EXISTS (
    SELECT 1 FROM workers
    WHERE id = p_worker_id
    AND password_hash = extensions.crypt(p_password, password_hash)
  );
END;
$$;

-- Set default password "Opti2026" for all workers
UPDATE workers SET password_hash = extensions.crypt('Opti2026', extensions.gen_salt('bf'));
