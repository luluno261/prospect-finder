# Prospect Finder

Application web de génération de prospects pour freelances et agences : recherche d'entreprises par secteur et zone géographique, extraction des coordonnées de contact (email, téléphone, décisionnaire, réseaux sociaux) et qualification automatique par IA.

## Stack

- Next.js (App Router, TypeScript, Tailwind CSS)
- [Firecrawl](https://www.firecrawl.dev) pour la recherche web et l'extraction des contacts
- API Mistral pour le scoring et les messages d'approche personnalisés

## Démarrage

```bash
npm install
cp .env.example .env.local   # renseigner FIRECRAWL_API_KEY et MISTRAL_API_KEY
npm run dev
```
