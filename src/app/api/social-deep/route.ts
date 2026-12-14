import { NextResponse } from "next/server";
import { listProspects, updateProspect } from "@/lib/store";
import { analyzeSocialProfile } from "@/lib/social-deep";
import type { SocialDeepAudit, SocialNetwork } from "@/lib/types";

export const maxDuration = 300;

export async function POST(request: Request) {
  if (!process.env.FIRECRAWL_API_KEY) {
    return NextResponse.json(
      { error: "FIRECRAWL_API_KEY manquante. Renseignez-la dans .env.local." },
      { status: 500 }
    );
  }

  let body: { prospect_id?: string; network?: string };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Corps de requête invalide." }, { status: 400 });
  }

  const network = body.network as SocialNetwork;
  if (network !== "instagram" && network !== "facebook") {
    return NextResponse.json({ error: "Réseau non pris en charge (instagram ou facebook)." }, { status: 400 });
  }

  const prospects = await listProspects();
  const prospect = prospects.find((p) => p.id === body.prospect_id);
  if (!prospect) {
    return NextResponse.json({ error: "Prospect introuvable." }, { status: 404 });
  }

  const profileUrl = prospect.socials[network];
  if (!profileUrl) {
    return NextResponse.json(
      { error: `Aucun profil ${network === "instagram" ? "Instagram" : "Facebook"} détecté pour ce prospect.` },
      { status: 400 }
    );
  }

  const result = await analyzeSocialProfile(profileUrl, network);
  if (!result.ok) {
    return NextResponse.json({ error: result.error }, { status: 502 });
  }

  const deep: SocialDeepAudit[] = [
    ...prospect.social_deep.filter((d) => d.network !== network),
    result.audit,
  ];
  const updated = await updateProspect(prospect.id, { social_deep: deep });
  if (!updated) {
    return NextResponse.json({ error: "Prospect introuvable." }, { status: 404 });
  }
  return NextResponse.json({ prospect: updated });
}
