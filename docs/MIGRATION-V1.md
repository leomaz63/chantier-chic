# Mise en production V1 — Guide de migration

Ce guide couvre le passage de la version Lovable (policies ouvertes, mots de passe maison) à la V1 sécurisée (Supabase Auth, RLS restrictives). Comptez environ 30 minutes. Faites-le à un moment où personne ne pointe.

## 0. Sauvegarde

Dans le Dashboard Supabase : Database → Backups, vérifiez qu'une sauvegarde récente existe (ou faites un export via `supabase db dump`).

## 1. Appliquer les migrations

```bash
supabase db push
```

Cela applique les deux nouvelles migrations :

- `20260707100000_security_auth_rls.sql` — Supabase Auth, rôles, RLS restrictives, affectations chantier, suppression du mot de passe admin en clair. Les compagnons ayant déjà pointé sur un chantier actif y sont automatiquement affectés (rien ne casse).
- `20260707101000_features_docs_tasks_notifications.sql` — demi-journées, documents, tâches, notifications.

**Dès cette étape, l'ancienne application ne peut plus se connecter** (les fonctions `verify_*_password` n'existent plus). Déployez le nouveau front dans la foulée.

## 2. Déployer l'Edge Function

```bash
supabase functions deploy admin-workers
```

Aucun secret à configurer : `SUPABASE_URL`, `SUPABASE_ANON_KEY` et `SUPABASE_SERVICE_ROLE_KEY` sont injectés automatiquement.

Dans le Dashboard : Authentication → Providers → Email, vérifiez que le provider Email est activé et désactivez « Confirm email » (les comptes compagnons utilisent des e-mails techniques non joignables ; l'Edge Function les crée déjà confirmés, mais ce réglage évite tout blocage lors d'un futur changement).

## 3. Créer le compte de l'associé (admin)

1. Dashboard → Authentication → Users → « Add user » : votre e-mail réel + un mot de passe fort. Cochez « Auto Confirm User ».
2. Copiez l'UUID du compte créé, puis dans SQL Editor :

```sql
INSERT INTO public.user_roles (user_id, role)
VALUES ('<uuid-du-compte>', 'admin');
```

Vous pouvez répéter l'opération pour un second associé.

## 4. Déployer le nouveau front

Aucune nouvelle variable d'environnement front : toujours `VITE_SUPABASE_URL` et `VITE_SUPABASE_PUBLISHABLE_KEY`.

## 5. Créer les comptes des compagnons existants

Connectez-vous en associé → onglet Compagnons. Un bandeau signale les compagnons sans compte de connexion : cliquez « Créer les comptes », saisissez un mot de passe temporaire (communiquez-le à l'équipe, chacun pourra ensuite être réinitialisé individuellement via « Réinitialiser mot de passe »).

## 6. Vérifier les affectations

Onglet Chantiers → « Gérer » sur chaque chantier actif → onglet Compagnons : cochez qui peut pointer où. La migration a repris les affectations historiques ; complétez si besoin. **Un compagnon non affecté ne voit aucun chantier et ne peut pas pointer.**

## 7. Contrôles de sécurité post-migration

À tester avec la seule clé anon (par exemple depuis la console du navigateur, déconnecté) :

```js
// Doit retourner 0 ligne (RLS) :
await supabase.from('workers').select('*');
await supabase.from('app_settings').select('*');
await supabase.from('attendance').select('*');
// Doit retourner uniquement id + nom des compagnons actifs :
await supabase.rpc('get_login_directory');
```

Connecté en compagnon : il ne doit voir que ses propres pointages/congés/messages, et uniquement ses chantiers affectés.

## Points d'attention

- **Bucket `site-photos`** : lecture publique conservée (les URLs publiques sont déjà en base et les photos d'avancement sont peu sensibles) ; l'upload exige désormais une session. Si vous voulez le rendre privé plus tard, il faudra migrer `site_photos.photo_url` vers des chemins + URLs signées.
- **Bucket `site-plans`** : privé, consultation via URLs signées (1 h), upload réservé à l'admin.
- **Annuaire de connexion** : la fonction `get_login_directory()` expose les prénoms des compagnons actifs sans session (nécessaire à l'écran « choisir son nom »). Rien d'autre n'est lisible sans connexion.
- Les anciens mots de passe (colonne `password_hash`) sont supprimés définitivement : tout passe par Supabase Auth.
