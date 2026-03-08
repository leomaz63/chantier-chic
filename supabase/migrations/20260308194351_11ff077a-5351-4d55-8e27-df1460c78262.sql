
-- Drop restrictive policies and recreate as permissive
DROP POLICY IF EXISTS "Allow all access to workers" ON public.workers;
DROP POLICY IF EXISTS "Allow all access to chantiers" ON public.chantiers;
DROP POLICY IF EXISTS "Allow all access to worker_rates" ON public.worker_rates;
DROP POLICY IF EXISTS "Allow all access to attendance" ON public.attendance;
DROP POLICY IF EXISTS "Allow all access to site_messages" ON public.site_messages;
DROP POLICY IF EXISTS "Allow all access to site_photos" ON public.site_photos;

CREATE POLICY "Allow all select on workers" ON public.workers FOR SELECT USING (true);
CREATE POLICY "Allow all insert on workers" ON public.workers FOR INSERT WITH CHECK (true);
CREATE POLICY "Allow all update on workers" ON public.workers FOR UPDATE USING (true) WITH CHECK (true);
CREATE POLICY "Allow all delete on workers" ON public.workers FOR DELETE USING (true);

CREATE POLICY "Allow all select on chantiers" ON public.chantiers FOR SELECT USING (true);
CREATE POLICY "Allow all insert on chantiers" ON public.chantiers FOR INSERT WITH CHECK (true);
CREATE POLICY "Allow all update on chantiers" ON public.chantiers FOR UPDATE USING (true) WITH CHECK (true);
CREATE POLICY "Allow all delete on chantiers" ON public.chantiers FOR DELETE USING (true);

CREATE POLICY "Allow all select on worker_rates" ON public.worker_rates FOR SELECT USING (true);
CREATE POLICY "Allow all insert on worker_rates" ON public.worker_rates FOR INSERT WITH CHECK (true);
CREATE POLICY "Allow all update on worker_rates" ON public.worker_rates FOR UPDATE USING (true) WITH CHECK (true);
CREATE POLICY "Allow all delete on worker_rates" ON public.worker_rates FOR DELETE USING (true);

CREATE POLICY "Allow all select on attendance" ON public.attendance FOR SELECT USING (true);
CREATE POLICY "Allow all insert on attendance" ON public.attendance FOR INSERT WITH CHECK (true);
CREATE POLICY "Allow all update on attendance" ON public.attendance FOR UPDATE USING (true) WITH CHECK (true);
CREATE POLICY "Allow all delete on attendance" ON public.attendance FOR DELETE USING (true);

CREATE POLICY "Allow all select on site_messages" ON public.site_messages FOR SELECT USING (true);
CREATE POLICY "Allow all insert on site_messages" ON public.site_messages FOR INSERT WITH CHECK (true);
CREATE POLICY "Allow all update on site_messages" ON public.site_messages FOR UPDATE USING (true) WITH CHECK (true);
CREATE POLICY "Allow all delete on site_messages" ON public.site_messages FOR DELETE USING (true);

CREATE POLICY "Allow all select on site_photos" ON public.site_photos FOR SELECT USING (true);
CREATE POLICY "Allow all insert on site_photos" ON public.site_photos FOR INSERT WITH CHECK (true);
CREATE POLICY "Allow all update on site_photos" ON public.site_photos FOR UPDATE USING (true) WITH CHECK (true);
CREATE POLICY "Allow all delete on site_photos" ON public.site_photos FOR DELETE USING (true);
