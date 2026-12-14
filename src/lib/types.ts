export type ProspectStatus = "nouveau" | "contacte" | "gagne" | "perdu";

export interface SocialLinks {
  linkedin: string;
  instagram: string;
  twitter: string;
  facebook: string;
}

export interface Prospect {
  id: string;
  company_name: string;
  domain: string;
  website: string;
  description: string;
  emails: string[];
  phones: string[];
  decision_maker: string;
  decision_maker_role: string;
  socials: SocialLinks;
  services: string[];
  company_size: string;
  signals: string[];
  score: number | null;
  pitch: string | null;
  audit_score: number | null;
  audit_issues: string[];
  social_score: number | null;
  social_issues: string[];
  ads_score: number | null;
  ads_issues: string[];
  ads_pixels: string[];
  status: ProspectStatus;
  notes: string;
  created_at: string;
}

export interface SearchSite {
  url: string;
  title: string;
  description: string;
}

export interface SearchRequestBody {
  metierId?: string;
  city?: string;
  query?: string;
  limit?: number;
}

export interface EnrichRequestBody {
  url: string;
  title?: string;
  description?: string;
  offer?: string;
}

export interface EnrichResponseBody {
  prospect: Prospect;
  skipped: boolean;
  emails_found: boolean;
  credits_note?: string;
}

export const STATUS_LABELS: Record<ProspectStatus, string> = {
  nouveau: "Nouveau",
  contacte: "Contacté",
  gagne: "Gagné",
  perdu: "Perdu",
};
