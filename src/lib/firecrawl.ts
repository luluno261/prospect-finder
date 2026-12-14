import type { SearchSite } from "./types";

const FIRECRAWL_API = "https://api.firecrawl.dev/v2";

const EXCLUDED_DOMAINS = [
  "linkedin.com",
  "facebook.com",
  "instagram.com",
  "twitter.com",
  "x.com",
  "youtube.com",
  "wikipedia.org",
  "google.com",
  "yelp.com",
  "tripadvisor.com",
  "pagesjaunes.fr",
  "pinterest.com",
  "tiktok.com",
  "github.com",
  "medium.com",
  "reddit.com",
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
      description: "Signaux d'opportunité commerciale observés: recrutement en cours, site qui date, absence de réservation en ligne, expansion, projet mentionné... Tableau vide si aucun.",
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
  ],
} as const;

export const EXTRACTION_PROMPT =
  "Extrait les informations de contact et de présentation de cette entreprise depuis le contenu de la page. " +
  "Ne renvoie que des informations réellement présentes dans la page: n'invente jamais une adresse email, un téléphone ou un nom.";

function headers(): HeadersInit {
  return {
    "Content-Type": "application/json",
    Authorization: `Bearer ${process.env.FIRECRAWL_API_KEY}`,
  };
}

export function domainFromUrl(url: string): string {
  return new URL(url).hostname.replace(/^www\./, "");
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
  const results: { url: string; title?: string; description?: string }[] = payload?.data ?? [];
  return results
    .filter((r) => {
      try {
        const domain = domainFromUrl(r.url);
        return !EXCLUDED_DOMAINS.some((d) => domain === d || domain.endsWith(`.${d}`));
      } catch {
        return false;
      }
    })
    .map((r) => ({ url: r.url, title: r.title ?? "", description: r.description ?? "" }));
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
}

async function scrapeJson(url: string): Promise<ScrapedJson | null> {
  const res = await fetch(`${FIRECRAWL_API}/scrape`, {
    method: "POST",
    headers: headers(),
    body: JSON.stringify({
      url,
      formats: ["json"],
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
  return (payload?.data?.json as ScrapedJson | undefined) ?? null;
}

function originOf(url: string): string {
  return new URL(url).origin;
}

export interface ContactData extends ScrapedJson {
  emails_found: boolean;
  pages_scraped: number;
}

export async function extractContactData(siteUrl: string): Promise<ContactData> {
  const home = await scrapeJson(siteUrl);
  const emails = home?.emails?.filter((e) => /.+@.+\..+/.test(e)) ?? [];
  let pages = home ? 1 : 0;
  let result = home;

  if (emails.length === 0) {
    const contact = await scrapeJson(`${originOf(siteUrl)}/contact`);
    if (contact) {
      pages += 1;
      result = {
        ...contact,
        company_name: contact.company_name || home?.company_name || "",
        description: contact.description || home?.description || "",
        emails: contact.emails?.length ? contact.emails : emails,
        phones: contact.phones?.length ? contact.phones : home?.phones ?? [],
        services: contact.services?.length ? contact.services : home?.services ?? [],
        buying_signals: contact.buying_signals?.length
          ? contact.buying_signals
          : home?.buying_signals ?? [],
      };
    }
  }

  const merged = result ?? {};
  const finalEmails = (merged.emails ?? []).filter((e) => /.+@.+\..+/.test(e));
  return {
    ...merged,
    emails: finalEmails,
    phones: merged.phones ?? [],
    emails_found: finalEmails.length > 0,
    pages_scraped: pages,
  };
}
