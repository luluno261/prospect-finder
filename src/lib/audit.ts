export interface SiteAudit {
  score: number;
  issues: string[];
  has_ssl: boolean;
  has_viewport: boolean;
  has_title: boolean;
  has_description: boolean;
  outdated_tech: string[];
}

interface AuditInput {
  url: string;
  title?: string | null;
  description?: string | null;
  html?: string | null;
  statusCode?: number | null;
  aiIssues?: string[];
  aiOutdated?: boolean;
}

const ISSUE_WEIGHTS: Record<string, number> = {
  "Site non sécurisé (HTTP, pas de certificat SSL)": 25,
  "Site non responsive (pas de version mobile)": 20,
  "Balise <title> absente ou trop courte": 15,
  "Meta description absente (mauvais SEO)": 10,
  "Aucun titre H1 sur la page d'accueil": 10,
  "Mentions de copyright anciennes (site à l'abandon)": 15,
  "Technologies datées détectées": 15,
  "Balises HTML obsolètes (<font>, <center>)": 10,
  "Aucune balise Open Graph (partage réseaux sociaux)": 5,
};

function clamp(n: number): number {
  return Math.max(0, Math.min(100, Math.round(n)));
}

export interface SocialAudit {
  score: number;
  issues: string[];
  profiles_found: number;
}

export interface AdsAudit {
  score: number | null;
  issues: string[];
  pixels: string[];
}

export function socialAudit(
  socials: { linkedin: string; instagram: string; twitter: string; facebook: string },
  socialFeedOnSite: boolean
): SocialAudit {
  const issues: string[] = [];
  const profiles: string[] = [];

  if (socials.instagram) profiles.push("Instagram");
  else issues.push("Aucun profil Instagram détecté");
  if (socials.facebook) profiles.push("Facebook");
  else issues.push("Aucune page Facebook détectée");
  if (socials.linkedin) profiles.push("LinkedIn");
  else issues.push("Aucun profil LinkedIn détecté");

  let score = profiles.length * 20;
  if (profiles.length >= 2) score += 10;
  if (socialFeedOnSite) score += 10;

  if (profiles.length === 0) {
    issues.length = 0;
    issues.push("Aucun réseau social détecté : visibilité sociale nulle");
    score = 0;
  } else if (profiles.length === 1) {
    issues.push("Présence sociale minimale (une seule plateforme)");
  } else if (!socialFeedOnSite) {
    issues.push("Contenu social non intégré au site (pas de flux ni de liens visibles)");
  }

  return { score: clamp(score), issues, profiles_found: profiles.length };
}

export function adsAudit(html: string | null): AdsAudit {
  if (html === null) return { score: null, issues: [], pixels: [] };
  const lower = html.toLowerCase();
  const pixels: string[] = [];

  if (/connect\.facebook\.net|fbq\(|fbevents\.js/.test(lower)) pixels.push("Meta Pixel");
  if (/googleadservices\.com|googletagmanager\.com|gtag\(|google-analytics\.com/.test(lower)) {
    pixels.push("Google Analytics/GTM/Ads");
  }
  if (/analytics\.tiktok\.com/.test(lower)) pixels.push("TikTok Pixel");
  if (/snap\.licdn\.com/.test(lower)) pixels.push("LinkedIn Insight Tag");
  if (/bat\.bing\.com|uetq\b/.test(lower)) pixels.push("Microsoft/Bing UET");

  const issues: string[] = [];
  const hasAnalytics = pixels.some((p) => p.startsWith("Google"));
  const hasSocialPixel = pixels.some((p) => p !== "Google Analytics/GTM/Ads");

  let score: number;
  if (pixels.length === 0) {
    score = 20;
    issues.push("Aucun pixel publicitaire ni outil de tracking détecté : campagne Meta/Google improbable");
  } else if (!hasSocialPixel) {
    score = 55;
    issues.push("Analytics présent mais aucun pixel social détecté : pas de campagne Meta/TikTok visible");
  } else if (!hasAnalytics) {
    score = 70;
    issues.push("Pixel social détecté mais pas de mesure d'audience (Google Analytics/GTM)");
  } else {
    score = 90;
  }

  return { score, issues, pixels };
}

export function auditSite(input: AuditInput): SiteAudit {
  const issues = new Set<string>();
  const outdated = new Set<string>();
  const html = input.html ?? "";
  const lower = html.toLowerCase();

  const has_ssl = input.url.startsWith("https://");
  if (!has_ssl) issues.add("Site non sécurisé (HTTP, pas de certificat SSL)");

  const title = (input.title ?? "").trim();
  const has_title = title.length >= 10;
  if (!has_title) issues.add("Balise <title> absente ou trop courte");

  const description = (input.description ?? "").trim();
  const has_description = description.length >= 20;
  if (!has_description) issues.add("Meta description absente (mauvais SEO)");

  const has_viewport = html === "" || /<meta[^>]+name=["']?viewport/i.test(html);
  if (!has_viewport) issues.add("Site non responsive (pas de version mobile)");

  if (html !== "" && !/<h1[\s>]/i.test(html)) issues.add("Aucun titre H1 sur la page d'accueil");

  const currentYear = new Date().getFullYear();
  const copyrightYears = [...html.matchAll(/(?:©|&copy;|copyright)\s*(\d{4})/gi)].map((m) => Number(m[1]));
  if (copyrightYears.length > 0 && Math.max(...copyrightYears) < currentYear - 2) {
    issues.add("Mentions de copyright anciennes (site à l'abandon)");
  }

  if (/jquery[.-](1\.\d|2\.\d)/i.test(lower)) outdated.add("jQuery 1.x/2.x (ancien)");
  if (/<font[\s>]/i.test(lower) || /<center[\s>]/i.test(lower) || /<marquee[\s>]/i.test(lower)) {
    issues.add("Balises HTML obsolètes (<font>, <center>)");
  }
  if (/\.(swf|fla)["'\s)]/i.test(lower)) outdated.add("Flash (obsolète)");
  if (outdated.size > 0) issues.add("Technologies datées détectées");

  if (!/property=["']?og:(title|image)|name=["']?twitter:card/i.test(html) && html !== "") {
    issues.add("Aucune balise Open Graph (partage réseaux sociaux)");
  }

  if (input.aiOutdated) issues.add("Design daté ou mal conçu (détection IA)");
  for (const aiIssue of input.aiIssues ?? []) {
    if (aiIssue.trim()) issues.add(aiIssue.trim());
  }

  let score = 100;
  for (const issue of issues) {
    score -= ISSUE_WEIGHTS[issue] ?? (issue.startsWith("Design daté") ? 15 : 5);
  }

  return {
    score: clamp(score),
    issues: [...issues],
    has_ssl,
    has_viewport,
    has_title,
    has_description,
    outdated_tech: [...outdated],
  };
}
