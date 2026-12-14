import { NextResponse } from "next/server";
import { searchSites } from "@/lib/firecrawl";
import { buildQueries, getMetier } from "@/lib/metiers";
import { generateQueries } from "@/lib/query-gen";
import { domainFromUrl } from "@/lib/firecrawl";

export const maxDuration = 120;

const MAX_CITIES = 3;

export async function POST(request: Request) {
  if (!process.env.FIRECRAWL_API_KEY) {
    return NextResponse.json(
      { error: "FIRECRAWL_API_KEY manquante. Renseignez-la dans .env.local." },
      { status: 500 }
    );
  }

  let body: { metierId?: string; target?: string; city?: string; cities?: string[]; query?: string; limit?: number };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Corps de requête invalide." }, { status: 400 });
  }

  const limit = Math.min(Math.max(Number(body.limit) || 10, 1), 20);
  const cities = [...new Set((body.cities ?? []).map((c) => c.trim()).filter(Boolean))].slice(0, MAX_CITIES);
  const singleCity = body.city?.trim() || cities[0] || "";
  const cityList = cities.length > 0 ? cities : singleCity ? [singleCity] : [];

  let queries: string[];
  if (body.metierId) {
    const metier = getMetier(body.metierId);
    if (!metier) {
      return NextResponse.json({ error: "Métier inconnu." }, { status: 400 });
    }
    if (cityList.length === 0) {
      return NextResponse.json({ error: "Indiquez au moins une ville ou zone." }, { status: 400 });
    }
    queries = cityList.flatMap((city) => buildQueries(metier, city, cityList.length > 1 ? 1 : 2));
  } else if ((body.target ?? "").trim()) {
    const target = (body.target ?? "").trim();
    const generated = await generateQueries(target, cityList);
    if (generated) {
      queries = generated.flatMap((q) =>
        cityList.length > 0
          ? cityList.map((city) => q.replace(/\{ville\}/g, city))
          : [q]
      );
    } else if (cityList.length > 0) {
      queries = cityList.flatMap((city) => [`${target} ${city}`, `${target} site officiel ${city}`]);
    } else {
      queries = [target, `${target} site officiel`];
    }
  } else {
    const query = (body.query ?? "").trim();
    if (!query) {
      return NextResponse.json(
        { error: "Décrivez votre cible ou saisissez une recherche libre." },
        { status: 400 }
      );
    }
    queries = [query];
  }

  try {
    const settled = await Promise.allSettled(
      queries.map((q) => searchSites(q, Math.ceil(limit / queries.length) + 1))
    );
    const byDomain = new Map<string, { url: string; title: string; description: string }>();
    for (const outcome of settled) {
      if (outcome.status !== "fulfilled") continue;
      for (const site of outcome.value) {
        try {
          const domain = domainFromUrl(site.url);
          if (!byDomain.has(domain)) {
            byDomain.set(domain, site);
          }
        } catch {
          // URL invalide: ignorée
        }
      }
    }
    const sites = [...byDomain.values()].slice(0, limit);
    if (sites.length === 0) {
      return NextResponse.json({
        sites,
        queries,
        error:
          "Aucun site trouvé pour cette recherche. Essayez une autre ville ou un autre métier.",
      });
    }
    return NextResponse.json({ sites, queries });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Erreur inconnue";
    return NextResponse.json({ error: `Recherche impossible: ${message}` }, { status: 502 });
  }
}
