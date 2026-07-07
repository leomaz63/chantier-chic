# Présence Chantier

Application interne de gestion de présence et de chantiers pour une PME de rénovation tous corps d'état. Deux rôles : **Compagnon** (pointage, photos, messages, congés, tâches, documents) et **Associé** (administration complète). Interface mobile-first, trilingue (roumain / français / russe).

Stack : React + TypeScript + Vite + Tailwind + shadcn/ui + Supabase (Auth, Postgres + RLS, Storage, Edge Functions). Projet initialement généré avec Lovable.

## État V1 (livré) vs V2 (à venir)

### V1 — en production

- **Sécurité** : authentification Supabase Auth (compagnons et associés), rôles en base (`user_roles`), **RLS restrictives sur toutes les tables** (un compagnon ne voit que ses données ; taux journaliers, paiements et paramètres réservés à l'associé). Plus aucun mot de passe stocké en clair. Détails et procédure : [`docs/MIGRATION-V1.md`](docs/MIGRATION-V1.md).
- **Affectations** : table `chantier_workers` — un compagnon ne voit et ne pointe que sur ses chantiers (garde-fou appliqué par les RLS, pas seulement par l'interface).
- **Pointage à la demi-journée** : choix Journée / Demi-journée ; tous les cumuls et coûts sont pondérés (coût = fraction × taux journalier ; l'indemnité grand déplacement reste versée en entier).
- **Documents de chantier** : liens externes (Google Drive…) + plans versionnés (PDF/images) dans un bucket privé, consultés via URLs signées ; la version la plus récente est mise en avant.
- **Tâches issues du devis** : import en collant les lignes du devis (une ligne = une tâche, ordre conservé), statut / priorité / assignation ; le compagnon voit ses tâches et met à jour leur statut.
- **Notifications in-app** : cloche côté compagnon, alimentée automatiquement (tâche assignée, décision de congé) — solution d'attente avant WhatsApp.

### V2 — préparé, non activé

- **WhatsApp Business** (tâche assignée, rappel de pointage, décision de congé) : architecture, prérequis Meta et checklist dans [`docs/WHATSAPP-V2.md`](docs/WHATSAPP-V2.md).

## Variables d'environnement

Front (fichier `.env`, inchangé par rapport à la version Lovable) :

```
VITE_SUPABASE_URL=…
VITE_SUPABASE_PUBLISHABLE_KEY=…
```

Edge Function `admin-workers` : aucun secret à configurer (les clés Supabase sont injectées automatiquement). Les secrets WhatsApp (`WHATSAPP_TOKEN`, `WHATSAPP_PHONE_NUMBER_ID`) ne concernent que la V2.

## Développement local

```sh
npm i
npm run dev     # serveur de développement
npm run build   # build de production
npm test        # tests (vitest)
```

## Déploiement / migration

Suivre pas à pas [`docs/MIGRATION-V1.md`](docs/MIGRATION-V1.md) : migrations SQL (`supabase db push`), déploiement de l'Edge Function (`supabase functions deploy admin-workers`), création du compte associé, synchronisation des comptes compagnons depuis l'interface, contrôles de sécurité.

## Notes de conception

- Les compagnons se connectent en choisissant leur nom + mot de passe ; techniquement chaque compagnon a un compte Auth avec un e-mail dérivé de son id (`w-<id>@presence-chantier.local`), jamais affiché.
- L'annuaire de connexion (`get_login_directory()`) n'expose que l'id et le nom des compagnons actifs — seul élément lisible sans session.
- Le bucket `site-photos` reste public en lecture (URLs publiques historiques) ; l'upload exige une session. Le bucket `site-plans` est privé.
