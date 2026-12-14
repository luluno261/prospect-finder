# Prospect Finder

Application web de génération de prospects pour freelances et agences : recherche d'entreprises par secteur et zone géographique, extraction des coordonnées de contact (email, téléphone, décisionnaire, réseaux sociaux) et qualification automatique par IA.

## Fonctionnement

1. **Votre profil d'abord, puis vos cibles** — renseignez votre offre (votre métier : refonte de sites web, community management, campagnes publicitaires...) une seule fois, elle est mémorisée. Décrivez ensuite librement les entreprises à cibler (ex. « restaurants », « cliniques dentaires », « PME industrielles ») et la zone : l'app génère les requêtes de recherche les plus efficaces (par IA via Mistral, ou avec des variantes automatiques). Des suggestions de cibles courantes sont proposées en un clic, et les audits sont hiérarchisés selon votre offre (un web designer verra d'abord l'audit site, un community manager l'audit réseaux sociaux, un traffic manager l'audit publicitaire).
2. **Analyse en lot (batch)** — tous les sites d'une recherche sont envoyés à Firecrawl en un seul appel batch et analysés en parallèle : 10 sites en ~1-2 minutes au lieu de 5-10. Repli automatique sur l'analyse séquentielle si le batch est indisponible.
3. **Extraction des contacts** — pour chaque site, extraction structurée (pages accueil + `/contact`) : emails, téléphones, nom et fonction du décideur, réseaux sociaux, services, taille et signaux d'opportunité. Chaque email est vérifié automatiquement (syntaxe, domaine jetable, faute de frappe, enregistrement MX — sans service externe).
3. **Audit digital complet** — chaque site est audité sur trois dimensions :
   - **Site web** (sur 100) : design daté (détection IA + technologies obsolètes), site non responsive, HTTP non sécurisé, SEO absent (title, meta description, H1, Open Graph), site à l'abandon (copyright ancien).
   - **Réseaux sociaux** (sur 100) : profils Instagram/Facebook/LinkedIn détectés, contenu social intégré au site — l'angle du community manager.
   - **Publicité** (sur 100) : pixels de tracking détectés dans le code (Meta Pixel, Google Analytics/GTM/Ads, TikTok, LinkedIn Insight, Bing UET) — l'angle du traffic manager. Aucun pixel = aucune campagne active probable.
   Un score bas sur l'une des dimensions = une opportunité commerciale, signalée par 🎯.
4. **Analyse approfondie des réseaux sociaux** (optionnelle, ≈5 crédits par page) — depuis la fiche d'un prospect, lancez l'analyse de sa page Instagram ou Facebook : abonnés, nombre de publications, fréquence estimée (publications/semaine), date du dernier post, niveau d'engagement (faible/moyen/élevé) et problèmes de gestion détectés. Résultat noté sur 100 et conservé dans la fiche.
5. **Qualification IA** — un score de pertinence 0-100 et un message d'approche personnalisé sont générés via l'API Mistral, à partir de votre offre et des trois audits (site, réseaux sociaux, publicité).
6. **Messages prêts à copier** — depuis la fiche d'un prospect, générez par IA une séquence complète : email avec objet + 2 relances (J+3, J+7), DM Instagram et LinkedIn avec relance, script d'appel (ouverture, questions de découverte, objections, rendez-vous). Chaque message est personnalisé avec l'offre et les audits du prospect, et copiable en un clic. L'envoi reste manuel (copier-coller) : simple, conforme RGPD et sans risque de blocage.
7. **Pipeline et relances** — suivez chaque prospect (Nouveau / Contacté / Gagné / Perdu) : le passage en « Contacté » horodate automatiquement le contact, et des alertes « Relance J+3 / J+7 à faire » apparaissent dans le tableau, avec tri dédié. Export CSV complet (audits, derniers contacts...).

## Stack

- Next.js (App Router, TypeScript, Tailwind CSS)
- Firecrawl (`/search`, `/scrape` avec extraction JSON + HTML) pour la collecte et l'audit
- API Mistral pour le scoring et les accroches
- Catalogue de métiers extensible dans `src/lib/metiers.ts` (templates de requêtes + axes d'audit par métier)
- Stockage : fichier JSON local (`data/prospects.json`), sans dépendance externe

## Démarrage

```bash
npm install
cp .env.example .env.local   # renseigner FIRECRAWL_API_KEY (et MISTRAL_API_KEY)
npm run dev
```

Ouvrez [http://localhost:3000](http://localhost:3000).

## Clés API

| Variable | Service | Rôle |
| --- | --- | --- |
| `FIRECRAWL_API_KEY` | [firecrawl.dev](https://www.firecrawl.dev) | Recherche + extraction (plan gratuit : 1 000 crédits/mois, ~5 crédits par page extraite) |
| `MISTRAL_API_KEY` | [console.mistral.ai](https://console.mistral.ai) | Score + accroche personnalisée (optionnelle : sans elle, la collecte fonctionne sans qualification) |

## Coût par recherche

Une recherche de 10 sites coûte environ 10 crédits (recherche) + 50 à 100 crédits (extraction, 1 à 2 pages par site), soit ~6 à 11 crédits par prospect. Le plan gratuit couvre donc environ 100 à 150 prospects par mois ; le plan Hobby (5 000 crédits) en couvre environ 500.

## Hébergement

N'importe quelle plateforme Node.js : Vercel, Railway, Render, VPS... Le stockage étant un fichier local, utilisez un volume persistant si la plateforme recycle le système de fichiers, ou remplacez `src/lib/store.ts` par une base de données.

## Limites à connaître

- Seules les informations **publiquement visibles** sur les sites sont collectées ; l'app n'invente rien (extraction guidée par consigne stricte anti-invention).
- Le scraping respecte les mécanismes standards de Firecrawl (robots.txt, rendu JS, anti-bot).
- Respectez le RGPD pour toute prospection par email : intérêt légitime, mention de désinscription, BDD déclarée.
