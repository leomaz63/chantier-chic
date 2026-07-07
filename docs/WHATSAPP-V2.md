# V2 — Intégration WhatsApp Business (Cloud API Meta)

Objectif : notifier les compagnons sur WhatsApp pour trois événements : nouvelle tâche assignée, rappel de pointage manquant, décision sur une demande de congé. En attendant, la V1 couvre ces cas avec des **notifications in-app** (cloche dans le tableau de bord compagnon), générées automatiquement par des triggers en base.

## Pourquoi ce n'est pas activable immédiatement

L'API WhatsApp Business impose des prérequis administratifs avec des délais :

1. **Compte Meta Business vérifié** — vérification de l'entreprise (Kbis, domaine, etc.), généralement quelques jours à quelques semaines.
2. **Un numéro de téléphone dédié** à l'API (il ne peut pas être utilisé en parallèle sur l'app WhatsApp classique).
3. **Templates de messages pré-approuvés** — tout message envoyé à l'initiative de l'entreprise (hors fenêtre de 24 h après un message du destinataire) doit utiliser un template validé par Meta. L'approbation d'un template prend de quelques minutes à quelques jours, et peut être refusée.
4. **Consentement des destinataires** — les compagnons doivent avoir accepté de recevoir ces messages (à formaliser, même pour une équipe interne).
5. **Coût** — facturation par conversation selon la grille Meta (les templates "utility" sont peu coûteux mais pas gratuits) ; prévoir une carte bancaire sur le compte Meta Business.

## Architecture cible (simple et adaptée à une petite structure)

```
Événement en base (trigger existant)          Supabase
  INSERT INTO notifications  ──────────────►  Database Webhook
                                                   │
                                                   ▼
                                        Edge Function send-whatsapp
                                        (lit le numéro du compagnon,
                                         choisit le template,
                                         appelle l'API Meta)
                                                   │
                                                   ▼
                                    POST graph.facebook.com/v21.0/
                                    {PHONE_NUMBER_ID}/messages
```

Concrètement :

1. **Réutiliser la table `notifications`** créée en V1 : c'est déjà la file d'événements (task_assigned, vacation_decided). Ajouter une colonne `wa_status text` (pending/sent/failed) et `wa_sent_at`.
2. **Database Webhook Supabase** sur `INSERT notifications` → appelle une Edge Function `send-whatsapp`.
3. **Edge Function `send-whatsapp`** : récupère le numéro du compagnon (nouvelle colonne `workers.phone`, format E.164 : +33612345678), mappe le type de notification vers un template approuvé, appelle la Cloud API, met à jour `wa_status`.
4. **Rappel de pointage manquant** : tâche planifiée (`pg_cron`, inclus dans Supabase) chaque soir à 18 h — pour chaque compagnon actif sans pointage du jour et sans congé approuvé couvrant la date, insérer une notification `type = 'attendance_reminder'` ; le webhook fait le reste.

## Templates à faire approuver (3 suffisent)

| Nom | Corps indicatif | Variables |
|---|---|---|
| `nouvelle_tache` | Nouvelle tâche sur {{1}} : {{2}} | chantier, description |
| `rappel_pointage` | N'oubliez pas d'enregistrer votre présence pour aujourd'hui. | — |
| `decision_conge` | Votre demande de congé du {{1}} au {{2}} a été {{3}}. | dates, décision |

Les créer en roumain, français et russe (Meta gère un template par langue) et envoyer selon la langue préférée du compagnon (nouvelle colonne `workers.preferred_lang`).

## Variables d'environnement à prévoir (secrets Edge Function)

```
WHATSAPP_TOKEN            # token permanent du System User Meta
WHATSAPP_PHONE_NUMBER_ID  # id du numéro dans Meta Business
```

À poser via `supabase secrets set` — jamais dans le code ni côté front.

## Checklist de passage en V2

- [ ] Compte Meta Business vérifié + numéro dédié
- [ ] 3 templates approuvés (x3 langues si besoin)
- [ ] Colonnes `workers.phone`, `workers.preferred_lang`, `notifications.wa_status`
- [ ] Edge Function `send-whatsapp` + secrets
- [ ] Database Webhook sur `notifications`
- [ ] `pg_cron` pour le rappel de pointage
- [ ] Consentement des compagnons documenté
