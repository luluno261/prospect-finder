import { NextResponse } from "next/server";
import {
  domainFromUrl,
  extractContactDataFromBatch,
  getBatchScrape,
  startBatchScrape,
} from "@/lib/firecrawl";
import { qualifyProspect } from "@/lib/mistral";
import { addProspect, findProspectByDomain } from "@/lib/store";

export const maxDuration = 300;

const MAX_URLS = 25;

export async function POST(request: Request) {
  if (!process.env.FIRECRAWL_API_KEY) {
    return NextResponse.json(
      { error: "FIRECRAWL_API_KEY manquante. Renseignez-la dans .env.local." },
      { status: 500 }
    );
  }

  let body: { urls?: string[]; offer?: string };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Corps de requête invalide." }, { status: 400 });
  }

  const urls = [...new Set((body.urls ?? []).map((u) => u.trim()).filter(Boolean))].slice(0, MAX_URLS);
  if (urls.length === 0) {
    return NextResponse.json({ error: "Aucune URL à analyser." }, { status: 400 });
  }

  try {
    const batchId = await startBatchScrape(urls);
    return NextResponse.json({ batch_id: batchId });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Erreur inconnue";
    return NextResponse.json({ error: message }, { status: 502 });
  }
}

async function processCompleted(
  results: Awaited<ReturnType<typeof getBatchScrape>>["results"],
  offer: string
) {
  const prospects = [];
  for (const result of results) {
    if (!result.url || !result.json) continue;
    try {
      const url = result.url;
      const domain = domainFromUrl(url);
      if (await findProspectByDomain(domain)) continue;
      const contact = await extractContactDataFromBatch(url, result);
      const qualification = await qualifyProspect(contact, url, offer);
      const prospect = await addProspect({
        company_name: contact.company_name || result.metadata?.title || domain,
        website: url,
        description: contact.description || "",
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
      prospects.push(prospect);
    } catch {
      // un site en échec ne bloque pas les autres
    }
  }
  return prospects;
}

export async function GET(request: Request) {
  if (!process.env.FIRECRAWL_API_KEY) {
    return NextResponse.json({ error: "FIRECRAWL_API_KEY manquante." }, { status: 500 });
  }

  const { searchParams } = new URL(request.url);
  const batchId = searchParams.get("batch_id");
  const offer = searchParams.get("offer") ?? "";
  if (!batchId) {
    return NextResponse.json({ error: "batch_id requis." }, { status: 400 });
  }

  try {
    const job = await getBatchScrape(batchId);
    if (job.status !== "completed" && job.status !== "failed") {
      return NextResponse.json({
        status: job.status,
        completed: job.completed,
        total: job.total,
        done: false,
        prospects: [],
      });
    }

    const prospects = job.status === "completed" ? await processCompleted(job.results, offer) : [];
    return NextResponse.json({
      status: job.status,
      completed: job.completed,
      total: job.total,
      done: true,
      prospects,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Erreur inconnue";
    return NextResponse.json({ error: message }, { status: 502 });
  }
}
