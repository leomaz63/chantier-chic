-- ============================================================================
-- FONCTIONNEL (V1) — demi-journées, documents de chantier, tâches (devis),
-- notifications in-app (solution d'attente avant WhatsApp, prévu en V2).
-- Toutes les nouvelles tables sont créées avec des policies restrictives.
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. Pointage à la demi-journée (modèle "taux journalier" conservé)
-- Coût = SUM(day_fraction × taux journalier du binôme compagnon/chantier).
-- ----------------------------------------------------------------------------

ALTER TABLE public.attendance
  ADD COLUMN day_fraction numeric(2,1) NOT NULL DEFAULT 1
  CHECK (day_fraction IN (0.5, 1));

-- ----------------------------------------------------------------------------
-- 2. Documents de chantier : liens (Google Drive, etc.) et plans versionnés
-- ----------------------------------------------------------------------------

CREATE TABLE public.site_links (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  chantier_id uuid NOT NULL REFERENCES public.chantiers(id) ON DELETE CASCADE,
  label text NOT NULL,
  url text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE public.site_plans (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  chantier_id uuid NOT NULL REFERENCES public.chantiers(id) ON DELETE CASCADE,
  label text NOT NULL,
  file_path text NOT NULL,          -- chemin dans le bucket privé site-plans
  mime_type text,
  created_at timestamptz NOT NULL DEFAULT now()  -- le plus récent = version courante
);

ALTER TABLE public.site_links ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.site_plans ENABLE ROW LEVEL SECURITY;

CREATE POLICY "site_links_select" ON public.site_links
  FOR SELECT USING (public.is_admin() OR public.is_assigned_to(chantier_id));
CREATE POLICY "site_links_admin_write" ON public.site_links
  FOR INSERT WITH CHECK (public.is_admin());
CREATE POLICY "site_links_admin_update" ON public.site_links
  FOR UPDATE USING (public.is_admin()) WITH CHECK (public.is_admin());
CREATE POLICY "site_links_admin_delete" ON public.site_links
  FOR DELETE USING (public.is_admin());

CREATE POLICY "site_plans_select" ON public.site_plans
  FOR SELECT USING (public.is_admin() OR public.is_assigned_to(chantier_id));
CREATE POLICY "site_plans_admin_write" ON public.site_plans
  FOR INSERT WITH CHECK (public.is_admin());
CREATE POLICY "site_plans_admin_update" ON public.site_plans
  FOR UPDATE USING (public.is_admin()) WITH CHECK (public.is_admin());
CREATE POLICY "site_plans_admin_delete" ON public.site_plans
  FOR DELETE USING (public.is_admin());

-- Bucket PRIVÉ pour les plans : lecture via URLs signées par les utilisateurs
-- authentifiés, écriture réservée à l'admin.
INSERT INTO storage.buckets (id, name, public) VALUES ('site-plans', 'site-plans', false);

CREATE POLICY "site_plans_authenticated_read" ON storage.objects
  FOR SELECT TO authenticated USING (bucket_id = 'site-plans');
CREATE POLICY "site_plans_admin_upload" ON storage.objects
  FOR INSERT TO authenticated WITH CHECK (bucket_id = 'site-plans' AND public.is_admin());
CREATE POLICY "site_plans_admin_remove" ON storage.objects
  FOR DELETE USING (bucket_id = 'site-plans' AND public.is_admin());

-- ----------------------------------------------------------------------------
-- 3. Tâches de chantier (import des lignes de devis)
-- ----------------------------------------------------------------------------

CREATE TABLE public.site_tasks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  chantier_id uuid NOT NULL REFERENCES public.chantiers(id) ON DELETE CASCADE,
  description text NOT NULL,
  status text NOT NULL DEFAULT 'todo' CHECK (status IN ('todo', 'in_progress', 'done')),
  priority integer NOT NULL DEFAULT 2 CHECK (priority BETWEEN 1 AND 3), -- 1=haute
  assigned_worker_id uuid REFERENCES public.workers(id) ON DELETE SET NULL,
  position integer NOT NULL DEFAULT 0,      -- conserve l'ordre du devis
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TRIGGER update_site_tasks_updated_at
  BEFORE UPDATE ON public.site_tasks
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

ALTER TABLE public.site_tasks ENABLE ROW LEVEL SECURITY;

-- Le compagnon voit les tâches qui lui sont assignées ; l'admin voit tout.
CREATE POLICY "site_tasks_select" ON public.site_tasks
  FOR SELECT USING (
    public.is_admin() OR assigned_worker_id = public.current_worker_id()
  );
CREATE POLICY "site_tasks_admin_insert" ON public.site_tasks
  FOR INSERT WITH CHECK (public.is_admin());
-- Le compagnon peut mettre à jour SES tâches (le trigger ci-dessous limite
-- cette mise à jour au seul champ status).
CREATE POLICY "site_tasks_update" ON public.site_tasks
  FOR UPDATE
  USING (public.is_admin() OR assigned_worker_id = public.current_worker_id())
  WITH CHECK (public.is_admin() OR assigned_worker_id = public.current_worker_id());
CREATE POLICY "site_tasks_admin_delete" ON public.site_tasks
  FOR DELETE USING (public.is_admin());

CREATE OR REPLACE FUNCTION public.restrict_worker_task_update()
RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT public.is_admin() THEN
    IF NEW.chantier_id      IS DISTINCT FROM OLD.chantier_id
       OR NEW.description   IS DISTINCT FROM OLD.description
       OR NEW.priority      IS DISTINCT FROM OLD.priority
       OR NEW.assigned_worker_id IS DISTINCT FROM OLD.assigned_worker_id
       OR NEW.position      IS DISTINCT FROM OLD.position THEN
      RAISE EXCEPTION 'Seul le statut peut être modifié par un compagnon';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER site_tasks_worker_guard
  BEFORE UPDATE ON public.site_tasks
  FOR EACH ROW EXECUTE FUNCTION public.restrict_worker_task_update();

-- ----------------------------------------------------------------------------
-- 4. Notifications in-app (fallback en attendant WhatsApp Business — V2)
-- ----------------------------------------------------------------------------

CREATE TABLE public.notifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  worker_id uuid NOT NULL REFERENCES public.workers(id) ON DELETE CASCADE,
  type text NOT NULL CHECK (type IN ('task_assigned', 'vacation_decided', 'info')),
  title text NOT NULL,
  body text,
  chantier_id uuid REFERENCES public.chantiers(id) ON DELETE SET NULL,
  read_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;

CREATE POLICY "notifications_select_own" ON public.notifications
  FOR SELECT USING (public.is_admin() OR worker_id = public.current_worker_id());
-- Le compagnon ne peut que marquer comme lues SES notifications.
CREATE POLICY "notifications_update_own" ON public.notifications
  FOR UPDATE
  USING (public.is_admin() OR worker_id = public.current_worker_id())
  WITH CHECK (public.is_admin() OR worker_id = public.current_worker_id());
CREATE POLICY "notifications_admin_insert" ON public.notifications
  FOR INSERT WITH CHECK (public.is_admin());
CREATE POLICY "notifications_admin_delete" ON public.notifications
  FOR DELETE USING (public.is_admin());

-- Génération automatique côté base (SECURITY DEFINER => passe outre RLS) :

-- a) décision sur une demande de congé
CREATE OR REPLACE FUNCTION public.notify_vacation_decision()
RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NEW.status IS DISTINCT FROM OLD.status AND NEW.status IN ('approved', 'rejected') THEN
    INSERT INTO notifications (worker_id, type, title, body)
    VALUES (
      NEW.worker_id,
      'vacation_decided',
      CASE WHEN NEW.status = 'approved' THEN 'notif.vacationApproved' ELSE 'notif.vacationRejected' END,
      to_char(NEW.start_date, 'DD/MM/YYYY') || ' → ' || to_char(NEW.end_date, 'DD/MM/YYYY')
    );
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER vacation_requests_notify
  AFTER UPDATE ON public.vacation_requests
  FOR EACH ROW EXECUTE FUNCTION public.notify_vacation_decision();

-- b) assignation d'une tâche à un compagnon
CREATE OR REPLACE FUNCTION public.notify_task_assignment()
RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NEW.assigned_worker_id IS NOT NULL
     AND (TG_OP = 'INSERT' OR NEW.assigned_worker_id IS DISTINCT FROM OLD.assigned_worker_id) THEN
    INSERT INTO notifications (worker_id, type, title, body, chantier_id)
    VALUES (NEW.assigned_worker_id, 'task_assigned', 'notif.taskAssigned', NEW.description, NEW.chantier_id);
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER site_tasks_notify_insert
  AFTER INSERT ON public.site_tasks
  FOR EACH ROW EXECUTE FUNCTION public.notify_task_assignment();
CREATE TRIGGER site_tasks_notify_update
  AFTER UPDATE ON public.site_tasks
  FOR EACH ROW EXECUTE FUNCTION public.notify_task_assignment();
