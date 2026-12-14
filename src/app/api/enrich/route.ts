import { NextResponse } from "next/server";
import { domainFromUrl, extractContactData } from "@/lib/firecrawl";
import { qualifyProspect } from "@/lib/mistral";
import { addProspect, findProspectByDomain } from "@/lib/store";
import type { EnrichResponseBody } from "@/lib/types";

export const maxDuration = 300;

export async function POST(request: Request) {
  if (!process.env.FIRECRAWL_API_KEY) {
    return NextResponse.json(
      { error: "FIRECRAWL_API_KEY manquante. Renseignez-la dans .env.local." },
      { status: 500 }
    );
  }

  let body: { url?: string; title?: string; description?: string; offer?: string };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Corps de requête invalide." }, { status: 400 });
  }

  const url = (body.url ?? "").trim();
  try {
    new URL(url);
  } catch {
    return NextResponse.json({ error: "URL invalide." }, { status: 400 });
  }

  const domain = domainFromUrl(url);
  const existing = await findProspectByDomain(domain);
  if (existing) {
    const response: EnrichResponseBody = {
      prospect: existing,
      skipped: true,
      emails_found: existing.emails.length > 0,
    };
    return NextResponse.json(response);
  }

  const contact = await extractContactData(url);
  const qualification = await qualifyProspect(contact, url, body.offer ?? "");

  const prospect = await addProspect({
    company_name: contact.company_name || body.title || domain,
    website: url,
    description: contact.description || body.description || "",
    emails: contact.emails ?? [],
    phones: contact.phones ?? [],
    decision_maker: contact.decision_maker_name ?? "",
    decision_maker_role: contact.decision_maker_role ?? "",
    socials: {
      linkedin: contact.linkedin_url ?? "",
      instagram: contact.instagram_url ?? "",
      twitter: contact.twitter_url ?? "",
      facebook: contact.facebook_url ?? "",
    },
    services: (contact.services ?? []).slice(0, 5),
    company_size: contact.company_size ?? "",
    signals: contact.buying_signals ?? [],
    score: qualification?.score ?? null,
    pitch: qualification?.pitch ?? null,
    audit_score: contact.audit.score,
    audit_issues: contact.audit.issues,
    social_score: contact.social_audit.score,
    social_issues: contact.social_audit.issues,
    ads_score: contact.ads_audit.score,
    ads_issues: contact.ads_audit.issues,
    ads_pixels: contact.ads_audit.pixels,
    social_deep: [],
    messages: null,
  });

  const response: EnrichResponseBody = {
    prospect,
    skipped: false,
    emails_found: prospect.emails.length > 0,
  };
  return NextResponse.json(response);
}
