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
