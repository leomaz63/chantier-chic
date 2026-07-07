// Edge Function : gestion des comptes compagnons (réservée aux admins).
//
// Actions :
//   { action: "create",         name, password, vacation_days? }
//   { action: "reset_password", worker_id, password }
//   { action: "sync",           default_password }   -> crée les comptes Auth
//                                                       des compagnons existants
//
// Convention : chaque compagnon a un e-mail technique dérivé de son id,
//   w-<worker_id>@presence-chantier.local
// Cet e-mail ne sert qu'à Supabase Auth ; il n'est jamais affiché.
//
// Les secrets SUPABASE_URL / SUPABASE_ANON_KEY / SUPABASE_SERVICE_ROLE_KEY
// sont injectés automatiquement par Supabase à l'exécution.

import { createClient } from "npm:@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
};

const workerEmail = (workerId: string) =>
  `w-${workerId}@presence-chantier.local`;

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  const json = (body: unknown, status = 200) =>
    new Response(JSON.stringify(body), {
      status,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });

  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const anonKey = Deno.env.get("SUPABASE_ANON_KEY")!;
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;

    // 1. Identifier l'appelant à partir de son JWT.
    const authHeader = req.headers.get("Authorization") ?? "";
    const callerClient = createClient(supabaseUrl, anonKey, {
      global: { headers: { Authorization: authHeader } },
    });
    const { data: userData, error: userError } =
      await callerClient.auth.getUser();
    if (userError || !userData?.user) {
      return json({ error: "Non authentifié" }, 401);
    }

    // 2. Vérifier que l'appelant est admin (via la service role, hors RLS).
    const admin = createClient(supabaseUrl, serviceKey);
    const { data: roleRow } = await admin
      .from("user_roles")
      .select("role")
      .eq("user_id", userData.user.id)
      .maybeSingle();
    if (roleRow?.role !== "admin") {
      return json({ error: "Réservé à l'associé" }, 403);
    }

    const body = await req.json();
    const action = body?.action as string;

    const createAuthAccount = async (workerId: string, password: string) => {
      const { data: created, error } = await admin.auth.admin.createUser({
        email: workerEmail(workerId),
        password,
        email_confirm: true,
      });
      if (error) throw error;
      const authUserId = created.user.id;
      const { error: roleErr } = await admin
        .from("user_roles")
        .upsert({ user_id: authUserId, role: "worker" });
      if (roleErr) throw roleErr;
      const { error: linkErr } = await admin
        .from("workers")
        .update({ auth_user_id: authUserId })
        .eq("id", workerId);
      if (linkErr) throw linkErr;
      return authUserId;
    };

    if (action === "create") {
      const { name, password, vacation_days } = body;
      if (!name?.trim() || !password || password.length < 6) {
        return json(
          { error: "Nom requis et mot de passe de 6 caractères minimum" },
          400,
        );
      }
      const { data: worker, error: insertErr } = await admin
        .from("workers")
        .insert({
          name: name.trim(),
          vacation_days_allowed: Number(vacation_days) || 25,
        })
        .select()
        .single();
      if (insertErr) throw insertErr;
      try {
        await createAuthAccount(worker.id, password);
      } catch (e) {
        // rollback de la fiche si le compte Auth échoue
        await admin.from("workers").delete().eq("id", worker.id);
        throw e;
      }
      return json({ ok: true, worker_id: worker.id });
    }

    if (action === "reset_password") {
      const { worker_id, password } = body;
      if (!worker_id || !password || password.length < 6) {
        return json({ error: "Mot de passe de 6 caractères minimum" }, 400);
      }
      const { data: worker, error } = await admin
        .from("workers")
        .select("id, auth_user_id")
        .eq("id", worker_id)
        .single();
      if (error || !worker) return json({ error: "Compagnon introuvable" }, 404);

      if (worker.auth_user_id) {
        const { error: updErr } = await admin.auth.admin.updateUserById(
          worker.auth_user_id,
          { password },
        );
        if (updErr) throw updErr;
      } else {
        await createAuthAccount(worker.id, password);
      }
      return json({ ok: true });
    }

    if (action === "sync") {
      const { default_password } = body;
      if (!default_password || default_password.length < 6) {
        return json(
          { error: "Mot de passe par défaut de 6 caractères minimum" },
          400,
        );
      }
      const { data: workers, error } = await admin
        .from("workers")
        .select("id, name")
        .is("auth_user_id", null)
        .eq("is_active", true);
      if (error) throw error;

      const results: { id: string; name: string; ok: boolean; error?: string }[] = [];
      for (const w of workers ?? []) {
        try {
          await createAuthAccount(w.id, default_password);
          results.push({ id: w.id, name: w.name, ok: true });
        } catch (e) {
          results.push({
            id: w.id,
            name: w.name,
            ok: false,
            error: e instanceof Error ? e.message : String(e),
          });
        }
      }
      return json({ ok: true, results });
    }

    return json({ error: `Action inconnue: ${action}` }, 400);
  } catch (e) {
    return json(
      { error: e instanceof Error ? e.message : String(e) },
      500,
    );
  }
});
