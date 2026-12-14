import { promises as fs } from "fs";
import path from "path";
import { randomUUID } from "crypto";
import type { Prospect, ProspectStatus, ProspectMessages, SocialDeepAudit } from "./types";

const DATA_DIR = path.join(process.cwd(), "data");
const DATA_FILE = path.join(DATA_DIR, "prospects.json");

async function readAll(): Promise<Prospect[]> {
  try {
    const raw = await fs.readFile(DATA_FILE, "utf-8");
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as Prospect[]) : [];
  } catch {
    return [];
  }
}

async function writeAll(prospects: Prospect[]): Promise<void> {
  await fs.mkdir(DATA_DIR, { recursive: true });
  await fs.writeFile(DATA_FILE, JSON.stringify(prospects, null, 2), "utf-8");
}

export async function listProspects(): Promise<Prospect[]> {
  const prospects = await readAll();
  return prospects.map(migrate).sort((a, b) => {
    const scoreA = a.score ?? -1;
    const scoreB = b.score ?? -1;
    if (scoreB !== scoreA) return scoreB - scoreA;
    return b.created_at.localeCompare(a.created_at);
  });
}

export async function findProspectByDomain(domain: string): Promise<Prospect | undefined> {
  const prospects = await readAll();
  return prospects.find((p) => p.domain === domain);
}

export interface NewProspectInput {
  company_name: string;
  website: string;
  description: string;
  emails: string[];
  phones: string[];
  decision_maker: string;
  decision_maker_role: string;
  socials: Prospect["socials"];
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
  social_deep: SocialDeepAudit[];
  messages: ProspectMessages | null;
  last_contact_at: string | null;
}

export async function addProspect(input: Omit<NewProspectInput, "last_contact_at">): Promise<Prospect> {
  const prospects = await readAll();
  const domain = new URL(input.website).hostname.replace(/^www\./, "");
  const prospect: Prospect = {
    id: randomUUID(),
    domain,
    status: "nouveau",
    notes: "",
    created_at: new Date().toISOString(),
    last_contact_at: null,
    ...input,
  };
  prospects.push(prospect);
  await writeAll(prospects);
  return prospect;
}

export async function updateProspect(
  id: string,
  patch: Partial<Pick<Prospect, "status" | "notes" | "score" | "pitch" | "social_deep" | "messages" | "last_contact_at">>
): Promise<Prospect | undefined> {
  const prospects = await readAll();
  const index = prospects.findIndex((p) => p.id === id);
  if (index === -1) return undefined;
  if (patch.status !== undefined) {
    const valid: ProspectStatus[] = ["nouveau", "contacte", "gagne", "perdu"];
    if (!valid.includes(patch.status)) return undefined;
  }
  if (patch.status === "contacte" && !patch.last_contact_at && !prospects[index].last_contact_at) {
    patch.last_contact_at = new Date().toISOString();
  }
  const updated = { ...prospects[index], ...patch };
  prospects[index] = updated;
  await writeAll(prospects);
  return updated;
}

function migrate(p: Prospect): Prospect {
  return {
    ...p,
    audit_score: p.audit_score ?? null,
    audit_issues: p.audit_issues ?? [],
    social_score: p.social_score ?? null,
    social_issues: p.social_issues ?? [],
    ads_score: p.ads_score ?? null,
    ads_issues: p.ads_issues ?? [],
    ads_pixels: p.ads_pixels ?? [],
    social_deep: p.social_deep ?? [],
    messages: p.messages ?? null,
    last_contact_at: p.last_contact_at ?? null,
  };
}

export async function deleteProspect(id: string): Promise<boolean> {
  const prospects = await readAll();
  const next = prospects.filter((p) => p.id !== id);
  if (next.length === prospects.length) return false;
  await writeAll(next);
  return true;
}
