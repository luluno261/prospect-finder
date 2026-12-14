import { NextResponse } from "next/server";
import { searchSites } from "@/lib/firecrawl";

export const maxDuration = 120;

export async function POST(request: Request) {
  if (!process.env.FIRECRAWL_API_KEY) {
    return NextResponse.json(
      { error: "FIRECRAWL_API_KEY manquante. Renseignez-la dans .env.local." },
      { status: 500 }
    );
  }

  let body: { query?: string; limit?: number };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Corps de requête invalide." }, { status: 400 });
  }

  const query = (body.query ?? "").trim();
  const limit = Math.min(Math.max(Number(body.limit) || 10, 1), 20);
  if (!query) {
    return NextResponse.json({ error: "La requête de recherche est obligatoire." }, { status: 400 });
  }

  try {
    const sites = await searchSites(query, limit);
    return NextResponse.json({ sites });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Erreur inconnue";
    return NextResponse.json({ error: `Recherche impossible: ${message}` }, { status: 502 });
  }
}
