-- ============================================================================
-- SÉCURITÉ (V1) — Migration vers Supabase Auth + RLS restrictives
--
-- Avant cette migration :
--   * toutes les policies étaient en USING (true) : n'importe qui disposant de
--     la clé anon pouvait lire/modifier toutes les tables ;
--   * app_settings contenait le mot de passe admin EN CLAIR, lisible en SELECT
--     anonyme ;
--   * l'authentification reposait sur un état localStorage non vérifiable.
--
-- Après cette migration :
--   * chaque compagnon et chaque associé possède un compte Supabase Auth
--     (session JWT réelle) ; les compagnons utilisent un e-mail technique
--     dérivé de leur id : w-<worker_id>@presence-chantier.local ;
--   * les rôles sont portés par la table user_roles (écrite uniquement par la
--     service role, via l'Edge Function admin-workers) ;
--   * toutes les policies sont réécrites : un compagnon ne voit que ses
--     propres données, l'associé (admin) voit tout ;
--   * le mot de passe admin en clair et les fonctions de mot de passe maison
--     sont supprimés.
--
-- IMPORTANT — à faire après application (voir docs/MIGRATION-V1.md) :
--   1. Créer le compte Auth de l'associé (Dashboard > Authentication > Users),
--      puis : INSERT INTO public.user_roles (user_id, role) VALUES ('<uuid>', 'admin');
--   2. Déployer l'Edge Function admin-workers et lancer l'action "sync" pour
--      créer les comptes Auth des compagnons existants.
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. Rôles et rattachement des compagnons à auth.users
-- ----------------------------------------------------------------------------

CREATE TABLE public.user_roles (
  user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  role text NOT NULL CHECK (role IN ('admin', 'worker')),
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.user_roles ENABLE ROW LEVEL SECURITY;

-- Chacun peut lire son propre rôle (nécessaire au chargement du profil).
CREATE POLICY "user_roles_select_own" ON public.user_roles
  FOR SELECT USING (user_id = auth.uid());
-- Aucune policy INSERT/UPDATE/DELETE : seules la service role (Edge Functions)
-- et les migrations écrivent dans cette table.

ALTER TABLE public.workers
  ADD COLUMN auth_user_id uuid UNIQUE REFERENCES auth.users(id) ON DELETE SET NULL;

-- ----------------------------------------------------------------------------
-- 2. Fonctions utilitaires (SECURITY DEFINER pour éviter la récursion RLS)
-- ----------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM user_roles
    WHERE user_id = auth.uid() AND role = 'admin'
  );
$$;

CREATE OR REPLACE FUNCTION public.current_worker_id()
RETURNS uuid
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = public
AS $$
  SELECT id FROM workers WHERE auth_user_id = auth.uid() LIMIT 1;
$$;

-- Annuaire de connexion : expose UNIQUEMENT id + nom des compagnons actifs
-- (nécessaire pour l'écran de connexion "choisir son nom"). Choix assumé :
-- les prénoms de l'équipe sont visibles pré-connexion, rien d'autre ne l'est.
CREATE OR REPLACE FUNCTION public.get_login_directory()
RETURNS TABLE (id uuid, name text)
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = public
AS $$
  SELECT id, name FROM workers WHERE is_active = true ORDER BY name;
$$;

GRANT EXECUTE ON FUNCTION public.get_login_directory() TO anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.is_admin() FROM anon;
REVOKE EXECUTE ON FUNCTION public.current_worker_id() FROM anon;

-- ----------------------------------------------------------------------------
-- 3. Affectation compagnons <-> chantiers (garde-fou de pointage, point 2.2)
-- ----------------------------------------------------------------------------

CREATE TABLE public.chantier_workers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  chantier_id uuid NOT NULL REFERENCES public.chantiers(id) ON DELETE CASCADE,
  worker_id uuid NOT NULL REFERENCES public.workers(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (chantier_id, worker_id)
);

ALTER TABLE public.chantier_workers ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION public.is_assigned_to(p_chantier_id uuid)
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM chantier_workers
    WHERE chantier_id = p_chantier_id
      AND worker_id = public.current_worker_id()
  );
$$;

-- Reprise de l'existant : tout compagnon actif ayant déjà pointé sur un
-- chantier y est affecté, pour ne rien casser à la mise en production.
INSERT INTO public.chantier_workers (chantier_id, worker_id)
SELECT DISTINCT a.chantier_id, a.worker_id
FROM public.attendance a
JOIN public.workers w ON w.id = a.worker_id AND w.is_active
JOIN public.chantiers c ON c.id = a.chantier_id AND c.is_active
ON CONFLICT DO NOTHING;

CREATE POLICY "chantier_workers_select" ON public.chantier_workers
  FOR SELECT USING (public.is_admin() OR worker_id = public.current_worker_id());
CREATE POLICY "chantier_workers_insert_admin" ON public.chantier_workers
  FOR INSERT WITH CHECK (public.is_admin());
CREATE POLICY "chantier_workers_delete_admin" ON public.chantier_workers
  FOR DELETE USING (public.is_admin());

-- ----------------------------------------------------------------------------
-- 4. Suppression des secrets exposés et des fonctions de mots de passe maison
-- ----------------------------------------------------------------------------

DELETE FROM public.app_settings WHERE key = 'admin_password';
DROP FUNCTION IF EXISTS public.verify_admin_password(text);
DROP FUNCTION IF EXISTS public.verify_worker_password(uuid, text);
DROP FUNCTION IF EXISTS public.set_worker_password(uuid, text);
ALTER TABLE public.workers DROP COLUMN IF EXISTS password_hash;

-- ----------------------------------------------------------------------------
-- 5. Réécriture complète des policies RLS
-- ----------------------------------------------------------------------------

-- 5.1 On supprime toutes les policies permissives existantes.
DO $$
DECLARE p record;
BEGIN
  FOR p IN
    SELECT policyname, tablename FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename IN ('workers','chantiers','worker_rates','attendance',
                        'site_messages','site_photos','vacation_requests',
                        'salary_payments','app_settings')
  LOOP
    EXECUTE format('DROP POLICY %I ON public.%I', p.policyname, p.tablename);
  END LOOP;
END $$;

-- 5.2 workers — le compagnon voit sa propre fiche, l'admin gère tout.
CREATE POLICY "workers_select" ON public.workers
  FOR SELECT USING (public.is_admin() OR auth_user_id = auth.uid());
CREATE POLICY "workers_insert_admin" ON public.workers
  FOR INSERT WITH CHECK (public.is_admin());
CREATE POLICY "workers_update_admin" ON public.workers
  FOR UPDATE USING (public.is_admin()) WITH CHECK (public.is_admin());
CREATE POLICY "workers_delete_admin" ON public.workers
  FOR DELETE USING (public.is_admin());

-- 5.3 chantiers — le compagnon voit les chantiers actifs auxquels il est
-- affecté, l'admin voit et gère tout.
CREATE POLICY "chantiers_select" ON public.chantiers
  FOR SELECT USING (
    public.is_admin() OR (is_active AND public.is_assigned_to(id))
  );
CREATE POLICY "chantiers_insert_admin" ON public.chantiers
  FOR INSERT WITH CHECK (public.is_admin());
CREATE POLICY "chantiers_update_admin" ON public.chantiers
  FOR UPDATE USING (public.is_admin()) WITH CHECK (public.is_admin());
CREATE POLICY "chantiers_delete_admin" ON public.chantiers
  FOR DELETE USING (public.is_admin());

-- 5.4 worker_rates (taux journaliers = donnée sensible) — admin uniquement.
CREATE POLICY "worker_rates_admin_all" ON public.worker_rates
  FOR ALL USING (public.is_admin()) WITH CHECK (public.is_admin());

-- 5.5 salary_payments — admin uniquement.
CREATE POLICY "salary_payments_admin_all" ON public.salary_payments
  FOR ALL USING (public.is_admin()) WITH CHECK (public.is_admin());

-- 5.6 app_settings — admin uniquement (plus jamais de SELECT anonyme).
CREATE POLICY "app_settings_admin_all" ON public.app_settings
  FOR ALL USING (public.is_admin()) WITH CHECK (public.is_admin());

-- 5.7 attendance — le compagnon pointe pour lui-même, sur un chantier auquel
-- il est affecté ; il consulte son propre historique ; l'admin gère tout.
CREATE POLICY "attendance_select" ON public.attendance
  FOR SELECT USING (public.is_admin() OR worker_id = public.current_worker_id());
CREATE POLICY "attendance_insert" ON public.attendance
  FOR INSERT WITH CHECK (
    public.is_admin()
    OR (worker_id = public.current_worker_id() AND public.is_assigned_to(chantier_id))
  );
CREATE POLICY "attendance_update_admin" ON public.attendance
  FOR UPDATE USING (public.is_admin()) WITH CHECK (public.is_admin());
CREATE POLICY "attendance_delete_admin" ON public.attendance
  FOR DELETE USING (public.is_admin());

-- 5.8 vacation_requests — le compagnon crée ses demandes (statut pending
-- imposé) et les consulte ; seul l'admin statue.
CREATE POLICY "vacation_select" ON public.vacation_requests
  FOR SELECT USING (public.is_admin() OR worker_id = public.current_worker_id());
CREATE POLICY "vacation_insert" ON public.vacation_requests
  FOR INSERT WITH CHECK (
    public.is_admin()
    OR (worker_id = public.current_worker_id() AND status = 'pending')
  );
CREATE POLICY "vacation_update_admin" ON public.vacation_requests
  FOR UPDATE USING (public.is_admin()) WITH CHECK (public.is_admin());
CREATE POLICY "vacation_delete_admin" ON public.vacation_requests
  FOR DELETE USING (public.is_admin());

-- 5.9 site_messages — le compagnon envoie pour lui-même sur ses chantiers.
CREATE POLICY "site_messages_select" ON public.site_messages
  FOR SELECT USING (public.is_admin() OR worker_id = public.current_worker_id());
CREATE POLICY "site_messages_insert" ON public.site_messages
  FOR INSERT WITH CHECK (
    public.is_admin()
    OR (worker_id = public.current_worker_id() AND public.is_assigned_to(chantier_id))
  );
CREATE POLICY "site_messages_delete_admin" ON public.site_messages
  FOR DELETE USING (public.is_admin());

-- 5.10 site_photos — idem messages.
CREATE POLICY "site_photos_select" ON public.site_photos
  FOR SELECT USING (public.is_admin() OR worker_id = public.current_worker_id());
CREATE POLICY "site_photos_insert" ON public.site_photos
  FOR INSERT WITH CHECK (
    public.is_admin()
    OR (worker_id = public.current_worker_id() AND public.is_assigned_to(chantier_id))
  );
CREATE POLICY "site_photos_delete_admin" ON public.site_photos
  FOR DELETE USING (public.is_admin());

-- ----------------------------------------------------------------------------
-- 6. Storage — l'upload de photos exige désormais une session authentifiée.
-- Le bucket site-photos reste public en LECTURE (photos d'avancement, faible
-- sensibilité, et les URLs publiques sont déjà enregistrées en base) ; seule
-- l'écriture est restreinte.
-- ----------------------------------------------------------------------------

DROP POLICY IF EXISTS "Anyone can upload site photos" ON storage.objects;
DROP POLICY IF EXISTS "Anyone can view site photos" ON storage.objects;

CREATE POLICY "site_photos_public_read" ON storage.objects
  FOR SELECT USING (bucket_id = 'site-photos');
CREATE POLICY "site_photos_authenticated_upload" ON storage.objects
  FOR INSERT TO authenticated WITH CHECK (bucket_id = 'site-photos');
CREATE POLICY "site_photos_admin_delete" ON storage.objects
  FOR DELETE USING (bucket_id = 'site-photos' AND public.is_admin());
