import type { SocialDeepAudit, SocialNetwork } from "./types";

const FIRECRAWL_API = "https://api.firecrawl.dev/v2";

const DEEP_SCHEMA = {
  type: "object",
  properties: {
    account_name: { type: "string", description: "Nom du compte ou de la page. Chaîne vide si introuvable." },
    bio: { type: "string", description: "Bio ou description du profil. Chaîne vide si absente." },
    followers: { type: "string", description: "Nombre d'abonnés ou de personnes qui aiment la page, tel qu'affiché (ex: \"1 234\", \"1,2 k\"). Chaîne vide si introuvable." },
    posts_total: { type: "string", description: "Nombre total de publications affiché sur le profil. Chaîne vide si introuvable." },
    posts_last_month: { type: "string", description: "Nombre de publications visibles datant d'environ 30 derniers jours, estimé depuis les posts visibles. Chaîne vide si impossible à estimer." },
    last_post: { type: "string", description: "Date de la publication la plus récente visible (format JJ/MM/AAAA ou \"il y a X jours\"). Chaîne vide si introuvable." },
    engagement_level: { type: "string", description: "Niveau d'engagement apparent des publications récentes : faible, moyen ou élevé (likes/commentaires visibles par rapport aux abonnés).", enum: ["faible", "moyen", "eleve"] },
    engagement_notes: { type: "string", description: "Observations brèves sur l'engagement (likes moyens, commentaires, réponses de la marque). Chaîne vide si aucune observation." },
    issues: {
      type: "array",
      items: { type: "string" },
      description: "Problèmes observés sur la gestion de ce compte : publications très espacées ou arrêtées, aucune réponse aux commentaires, contenu peu varié, bio incomplète, aucune publication récente visible... Tableau vide si rien à signaler.",
    },
  },
  required: [
    "account_name",
    "bio",
    "followers",
    "posts_total",
    "posts_last_month",
    "last_post",
    "engagement_level",
    "engagement_notes",
    "issues",
  ],
} as const;

const DEEP_PROMPT =
  "Analyse ce profil de réseau social d'entreprise : renseigne les statistiques visibles (abonnés, nombre de publications) " +
  "et estime la régularité de publication et l'engagement à partir des publications visibles. " +
  "N'invente aucune donnée absente.";

export function extractHandle(url: string, network: SocialNetwork): string | null {
  try {
    const { pathname, searchParams } = new URL(url);
    if (network === "instagram") {
      const parts = pathname.split("/").filter(Boolean);
      const reserved = ["p", "reel", "reels", "explore", "stories", "tv"];
      const handle = parts.find((part) => !reserved.includes(part.toLowerCase()));
      return handle ? handle.toLowerCase() : null;
    }
    const idParam = searchParams.get("id");
    if (idParam) return `profile.php?id=${idParam}`;
    const parts = pathname.split("/").filter(Boolean);
    const reserved = ["pages", "people", "pg", "groups", "events"];
    const handle = parts.find((part) => !reserved.includes(part.toLowerCase()));
    return handle ? handle : null;
  } catch {
    return null;
  }
}

function parseCount(value: string): number | null {
  const cleaned = value.replace(/[\s\u00a0]/g, "").replace(",", ".");
  const match = cleaned.match(/(\d+(?:\.\d+)?)\s*(k|m)?/i);
  if (!match) return null;
  const num = Number(match[1]);
  if (!Number.isFinite(num)) return null;
  if (match[2]?.toLowerCase() === "k") return num * 1000;
  if (match[2]?.toLowerCase() === "m") return num * 1000000;
  return num;
}

function scoreDeep(deep: Omit<SocialDeepAudit, "score">): number | null {
  let score = 100;
  const lastMonth = parseCount(deep.posts_last_month);
  if (lastMonth !== null) {
    const perWeek = lastMonth / 4.3;
    if (perWeek < 0.5) score -= 40;
    else if (perWeek < 2) score -= 25;
    else if (perWeek < 4) score -= 10;
  } else {
    score -= 20;
  }
  if (deep.engagement === "faible") score -= 30;
  else if (deep.engagement === "moyen") score -= 10;
  score -= deep.issues.length * 5;
  return Math.max(0, Math.min(100, Math.round(score)));
}

interface DeepScrapeResult {
  ok: true;
  audit: SocialDeepAudit;
}

interface DeepScrapeError {
  ok: false;
  error: string;
}

export async function analyzeSocialProfile(
  profileUrl: string,
  network: SocialNetwork
): Promise<DeepScrapeResult | DeepScrapeError> {
  const handle = extractHandle(profileUrl, network);
  if (!handle) return { ok: false, error: "Impossible d'extraire l'identifiant du profil depuis l'URL." };

  const target =
    network === "instagram"
      ? `https://www.instagram.com/${handle}/`
      : handle.startsWith("profile.php")
        ? `https://www.facebook.com/${handle}`
        : `https://www.facebook.com/${handle}/`;

  const res = await fetch(`${FIRECRAWL_API}/scrape`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${process.env.FIRECRAWL_API_KEY}`,
    },
    body: JSON.stringify({
      url: target,
      formats: ["json"],
      timeout: 90000,
      jsonOptions: { prompt: DEEP_PROMPT, schema: DEEP_SCHEMA },
    }),
  });

  if (!res.ok) {
    const text = await res.text().catch(() => "");
    return {
      ok: false,
      error: `Analyse impossible (${res.status}). ${network === "facebook" ? "Facebook limite fortement l'accès automatisé." : "Réessayez plus tard."} ${text.slice(0, 150)}`,
    };
  }

  const payload = await res.json();
  const json = payload?.data?.json;
  if (!json) return { ok: false, error: "Page analysée mais données illisibles (profil privé ou protégé)." };

  const lastMonth = parseCount(String(json.posts_last_month ?? ""));
  const base: Omit<SocialDeepAudit, "score"> = {
    network,
    handle,
    profile_url: profileUrl,
    account_name: String(json.account_name ?? ""),
    followers: String(json.followers ?? ""),
    posts_total: String(json.posts_total ?? ""),
    posts_last_month: String(json.posts_last_month ?? ""),
    posts_per_week: lastMonth !== null ? Math.round((lastMonth / 4.3) * 10) / 10 : null,
    last_post: String(json.last_post ?? ""),
    engagement: String(json.engagement_level ?? ""),
    engagement_notes: String(json.engagement_notes ?? ""),
    issues: Array.isArray(json.issues) ? json.issues.filter((i: unknown) => typeof i === "string") : [],
    analyzed_at: new Date().toISOString(),
  };

  return { ok: true, audit: { ...base, score: scoreDeep(base) } };
}
