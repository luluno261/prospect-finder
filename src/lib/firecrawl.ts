import type { SearchSite } from "./types";
import { adsAudit, auditSite, socialAudit, type AdsAudit, type SiteAudit, type SocialAudit } from "./audit";

const FIRECRAWL_API = "https://api.firecrawl.dev/v2";

const ALWAYS_EXCLUDED_DOMAINS = [
  "linkedin.com",
  "facebook.com",
  "instagram.com",
  "twitter.com",
  "x.com",
  "youtube.com",
  "wikipedia.org",
  "google.com",
  "pinterest.com",
  "tiktok.com",
  "github.com",
  "medium.com",
  "reddit.com",
];

const AGGREGATOR_DOMAINS = [
  "tripadvisor.com",
  "yelp.com",
  "pagesjaunes.fr",
  "booking.com",
  "expedia.com",
  "hotels.com",
  "airbnb.com",
  "leboncoin.fr",
  "trivago.com",
  "thefork.fr",
  "lafourchette.com",
  "michelin.fr",
  "solocal.com",
];

const CONTACT_SCHEMA = {
  type: "object",
  properties: {
    company_name: {
      type: "string",
      description: "Nom officiel de l'entreprise. Chaîne vide si introuvable.",
    },
    description: {
      type: "string",
      description: "Description en une phrase de l'activité de l'entreprise. Chaîne vide si introuvable.",
    },
    emails: {
      type: "array",
      items: { type: "string" },
      description: "Adresses email publiques trouvées sur la page (contact, commercial, hello...). Exclure les images et les emails de candidature.",
    },
    phones: {
      type: "array",
      items: { type: "string" },
      description: "Numéros de téléphone publics trouvés sur la page, format international si possible.",
    },
    decision_maker_name: {
      type: "string",
      description: "Nom du dirigeant, fondateur ou responsable identifiable sur la page. Chaîne vide si introuvable.",
    },
    decision_maker_role: {
      type: "string",
      description: "Fonction du dirigeant identifié (ex: Fondateur, Gérant, Directrice). Chaîne vide si introuvable.",
    },
    linkedin_url: { type: "string", description: "URL de la page LinkedIn de l'entreprise. Chaîne vide si absente." },
    instagram_url: { type: "string", description: "URL de la page Instagram de l'entreprise. Chaîne vide si absente." },
    twitter_url: { type: "string", description: "URL de la page X/Twitter de l'entreprise. Chaîne vide si absente." },
    facebook_url: { type: "string", description: "URL de la page Facebook de l'entreprise. Chaîne vide si absente." },
    services: {
      type: "array",
      items: { type: "string" },
      description: "Principaux produits ou services proposés par l'entreprise (5 maximum).",
    },
    company_size: {
      type: "string",
      description: "Taille estimée de l'entreprise si mentionnée (ex: 2-10 salariés, TPE, PME). Chaîne vide si inconnue.",
    },
    buying_signals: {
      type: "array",
      items: { type: "string" },
      description: "Signaux d'opportunité commerciale observés: recrutement en cours, absence de réservation en ligne, expansion, projet mentionné... Tableau vide si aucun.",
    },
    website_outdated: {
      type: "boolean",
      description: "Vrai si le site semble visuellement daté, mal conçu ou négligé (design ancien, photos de mauvaise qualité, navigation confuse, informations obsolètes).",
    },
    website_issues: {
      type: "array",
      items: { type: "string" },
      description: "Problèmes de qualité du site web observés (ex: design des années 2010, pas de photos, menu cassé, contenu obsolète, pas de bouton de contact). Tableau vide si le site est de bonne qualité.",
    },
    social_feed_on_site: {
      type: "boolean",
      description: "Vrai si la page intègre du contenu de réseaux sociaux (flux Instagram/Facebook intégré, icônes de réseaux sociaux bien visibles, derniers posts affichés).",
    },
  },
  required: [
    "company_name",
    "description",
    "emails",
    "phones",
    "decision_maker_name",
    "decision_maker_role",
    "linkedin_url",
    "instagram_url",
    "twitter_url",
    "facebook_url",
    "services",
    "company_size",
    "buying_signals",
    "website_outdated",
    "website_issues",
    "social_feed_on_site",
  ],
} as const;

export const EXTRACTION_PROMPT =
  "Extrait les informations de contact et de présentation de cette entreprise depuis le contenu de la page. " +
  "Évalue aussi la qualité du site web. Ne renvoie que des informations réellement présentes: n'invente jamais une adresse email, un téléphone ou un nom.";

function headers(): HeadersInit {
  return {
    "Content-Type": "application/json",
    Authorization: `Bearer ${process.env.FIRECRAWL_API_KEY}`,
  };
}

export function domainFromUrl(url: string): string {
  return new URL(url).hostname.replace(/^www\./, "");
}

function isAggregator(domain: string): boolean {
  return AGGREGATOR_DOMAINS.some((d) => domain === d || domain.endsWith(`.${d}`));
}

export async function searchSites(query: string, limit: number): Promise<SearchSite[]> {
  const res = await fetch(`${FIRECRAWL_API}/search`, {
    method: "POST",
    headers: headers(),
    body: JSON.stringify({ query, limit }),
  });
  if (!res.ok) {
    const text = await res.text().catch(() => "");
    throw new Error(`Firecrawl search ${res.status}: ${text.slice(0, 300)}`);
  }
  const payload = await res.json();
  const raw = payload?.data;
  const results: { url: string; title?: string; description?: string }[] = Array.isArray(raw)
    ? raw
    : Array.isArray(raw?.web)
      ? raw.web
      : [];
  return results
    .map((r) => {
      let aggregator = false;
      let keep = false;
      try {
        const domain = domainFromUrl(r.url);
        keep = !ALWAYS_EXCLUDED_DOMAINS.some((d) => domain === d || domain.endsWith(`.${d}`));
        aggregator = isAggregator(domain);
      } catch {
        keep = false;
      }
      return keep
        ? { url: r.url, title: r.title ?? "", description: r.description ?? "", aggregator }
        : null;
    })
    .filter((s): s is SearchSite => s !== null);
}

interface ScrapeResult {
  json: ScrapedJson | null;
  html: string | null;
  metadata: {
    title?: string | null;
    description?: string | null;
    statusCode?: number | null;
    sourceURL?: string;
    url?: string;
  } | null;
}

interface ScrapedJson {
  company_name?: string;
  description?: string;
  emails?: string[];
  phones?: string[];
  decision_maker_name?: string;
  decision_maker_role?: string;
  linkedin_url?: string;
  instagram_url?: string;
  twitter_url?: string;
  facebook_url?: string;
  services?: string[];
  company_size?: string;
  buying_signals?: string[];
  website_outdated?: boolean;
  website_issues?: string[];
  social_feed_on_site?: boolean;
}

async function scrapeJson(url: string): Promise<ScrapeResult | null> {
  const res = await fetch(`${FIRECRAWL_API}/scrape`, {
    method: "POST",
    headers: headers(),
    body: JSON.stringify({
      url,
      formats: ["json", "html"],
      onlyMainContent: false,
      timeout: 60000,
      jsonOptions: { prompt: EXTRACTION_PROMPT, schema: CONTACT_SCHEMA },
    }),
  });
  if (!res.ok) {
    await res.text().catch(() => "");
    return null;
  }
  const payload = await res.json();
  const data = payload?.data;
  return {
    json: (data?.json as ScrapedJson | undefined) ?? null,
    html: (data?.html as string | undefined) ?? null,
    metadata: (data?.metadata as ScrapeResult["metadata"]) ?? null,
  };
}

function originOf(url: string): string {
  return new URL(url).origin;
}

export interface ContactData extends ScrapedJson {
  emails_found: boolean;
  pages_scraped: number;
  audit: SiteAudit;
  social_audit: SocialAudit;
  ads_audit: AdsAudit;
}

function mergeContactPages(
  siteUrl: string,
  home: ScrapeResult | null,
  contactPage: ScrapeResult | null
): ContactData {
  const emails = home?.json?.emails?.filter((e) => /.+@.+\..+/.test(e)) ?? [];
  let pages = home?.json ? 1 : 0;
  let result = home?.json ?? null;

  if (emails.length === 0 && contactPage?.json) {
    pages += 1;
    result = {
      ...contactPage.json,
      company_name: contactPage.json.company_name || home?.json?.company_name || "",
      description: contactPage.json.description || home?.json?.description || "",
      emails: contactPage.json.emails?.length ? contactPage.json.emails : emails,
      phones: contactPage.json.phones?.length ? contactPage.json.phones : home?.json?.phones ?? [],
      services: contactPage.json.services?.length ? contactPage.json.services : home?.json?.services ?? [],
      buying_signals: contactPage.json.buying_signals?.length
        ? contactPage.json.buying_signals
        : home?.json?.buying_signals ?? [],
    };
  }

  const merged = result ?? {};
  const finalEmails = (merged.emails ?? []).filter((e) => /.+@.+\..+/.test(e));
  const audit = auditSite({
    url: siteUrl,
    title: home?.metadata?.title ?? home?.json?.description ?? null,
    description: home?.metadata?.description ?? null,
    html: home?.html ?? null,
    statusCode: home?.metadata?.statusCode ?? null,
    aiIssues: merged.website_issues ?? [],
    aiOutdated: merged.website_outdated ?? false,
  });

  return {
    ...merged,
    emails: finalEmails,
    phones: merged.phones ?? [],
    emails_found: finalEmails.length > 0,
    pages_scraped: pages,
    audit,
    social_audit: socialAudit(
      {
        linkedin: merged.linkedin_url ?? "",
        instagram: merged.instagram_url ?? "",
        twitter: merged.twitter_url ?? "",
        facebook: merged.facebook_url ?? "",
      },
      merged.social_feed_on_site ?? false
    ),
    ads_audit: adsAudit(home?.html ?? null),
  };
}

export async function extractContactData(siteUrl: string): Promise<ContactData> {
  const home = await scrapeJson(siteUrl);
  const hasEmails = (home?.json?.emails?.filter((e) => /.+@.+\..+/.test(e)) ?? []).length > 0;
  const contactPage = hasEmails ? null : await scrapeJson(`${originOf(siteUrl)}/contact`);
  return mergeContactPages(siteUrl, home, contactPage);
}

export async function extractContactDataFromBatch(
  siteUrl: string,
  home: ScrapeResult | null
): Promise<ContactData> {
  const hasEmails = (home?.json?.emails?.filter((e) => /.+@.+\..+/.test(e)) ?? []).length > 0;
  const contactPage = hasEmails ? null : await scrapeJson(`${originOf(siteUrl)}/contact`);
  return mergeContactPages(siteUrl, home, contactPage);
}

export const BATCH_SCRAPE_OPTIONS = {
  formats: ["json", "html"],
  onlyMainContent: false,
  jsonOptions: { prompt: EXTRACTION_PROMPT, schema: CONTACT_SCHEMA },
} as const;

export interface BatchJobStatus {
  status: string;
  completed: number;
  total: number;
  results: (ScrapeResult & { url: string })[];
}

export async function startBatchScrape(urls: string[]): Promise<string> {
  const res = await fetch(`${FIRECRAWL_API}/batch/scrape`, {
    method: "POST",
    headers: headers(),
    body: JSON.stringify({ urls, ...BATCH_SCRAPE_OPTIONS }),
  });
  if (!res.ok) {
    const text = await res.text().catch(() => "");
    throw new Error(`Batch scrape refusé (${res.status}): ${text.slice(0, 200)}`);
  }
  const payload = await res.json();
  if (!payload?.id) throw new Error("Batch scrape: identifiant de tâche manquant.");
  return payload.id as string;
}

export async function getBatchScrape(id: string): Promise<BatchJobStatus> {
  const res = await fetch(`${FIRECRAWL_API}/batch/scrape/${id}`, { headers: headers() });
  if (!res.ok) {
    const text = await res.text().catch(() => "");
    throw new Error(`Statut batch impossible (${res.status}): ${text.slice(0, 200)}`);
  }
  const payload = await res.json();
  const results: (ScrapeResult & { url: string })[] = (payload?.data ?? []).map(
    (d: Record<string, unknown>) => {
      const metadata = (d.metadata as ScrapeResult["metadata"]) ?? null;
      const url =
        (metadata?.sourceURL as string | undefined) ??
        (metadata?.url as string | undefined) ??
        (d.url as string | undefined) ??
        "";
      return {
        url,
        json: (d.json as ScrapedJson | undefined) ?? null,
        html: (d.html as string | undefined) ?? null,
        metadata,
      };
    }
  );
  return {
    status: String(payload?.status ?? "unknown"),
    completed: Number(payload?.completed ?? 0),
    total: Number(payload?.total ?? 0),
    results,
  };
}
