import { NextResponse } from "next/server";
import { searchSites } from "@/lib/firecrawl";
import { buildQueries, getMetier } from "@/lib/metiers";
import { generateQueries } from "@/lib/query-gen";
import { domainFromUrl } from "@/lib/firecrawl";
import type { SearchSite } from "@/lib/types";

export const maxDuration = 120;

const MAX_CITIES = 3;

interface Partition {
  direct: Map<string, SearchSite>;
  aggregator: Map<string, SearchSite>;
}

function partition(sites: SearchSite[]): Partition {
  const result: Partition = { direct: new Map(), aggregator: new Map() };
  for (const site of sites) {
    try {
      const domain = domainFromUrl(site.url);
      const target = site.aggregator ? result.aggregator : result.direct;
      if (!target.has(domain)) target.set(domain, site);
    } catch {
      // URL invalide: ignorée
    }
  }
  return result;
}

function pickSites(part: Partition, limit: number): SearchSite[] {
  return [...part.direct.values(), ...part.aggregator.values()].slice(0, limit);
}

async function runQueries(
  queries: string[],
  perQueryLimit: number
): Promise<{ sites: SearchSite[]; errors: string[] }> {
  const settled = await Promise.allSettled(
    queries.map((q) => searchSites(q, perQueryLimit))
  );
  const sites = settled.flatMap((outcome) =>
    outcome.status === "fulfilled" ? outcome.value : []
  );
  const errors = settled.flatMap((outcome) =>
    outcome.status === "rejected"
      ? [outcome.reason instanceof Error ? outcome.reason.message : String(outcome.reason)]
      : []
  );
  return { sites, errors };
}

export async function POST(request: Request) {
  if (!process.env.FIRECRAWL_API_KEY) {
    return NextResponse.json(
      { error: "FIRECRAWL_API_KEY manquante. Renseignez-la dans .env.local." },
      { status: 500 }
    );
  }

  let body: {
    metierId?: string;
    target?: string;
    city?: string;
    cities?: string[];
    query?: string;
    limit?: number;
  };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Corps de requête invalide." }, { status: 400 });
  }

  const limit = Math.min(Math.max(Number(body.limit) || 10, 1), 20);
  const cities = [...new Set((body.cities ?? []).map((c) => c.trim()).filter(Boolean))].slice(0, MAX_CITIES);
  const singleCity = body.city?.trim() || cities[0] || "";
  const cityList = cities.length > 0 ? cities : singleCity ? [singleCity] : [];

  let primaryQueries: string[];
  let fallbackQueries: string[];
  let label: string;

  if (body.metierId) {
    const metier = getMetier(body.metierId);
    if (!metier) {
      return NextResponse.json({ error: "Métier inconnu." }, { status: 400 });
    }
    if (cityList.length === 0) {
      return NextResponse.json({ error: "Indiquez au moins une ville ou zone." }, { status: 400 });
    }
    label = metier.label;
    primaryQueries = cityList.flatMap((city) => buildQueries(metier, city, cityList.length > 1 ? 1 : 2));
    fallbackQueries = cityList.flatMap((city) => [
      `${metier.label.toLowerCase()} ${city}`,
      `${metier.label.toLowerCase()} ${city} contact`,
    ]);
  } else if ((body.target ?? "").trim()) {
    const target = (body.target ?? "").trim();
    label = target;
    const generated = await generateQueries(target, cityList);
    if (generated) {
      primaryQueries = generated.flatMap((q) =>
        cityList.length > 0 ? cityList.map((city) => q.replace(/\{ville\}/g, city)) : [q]
      );
    } else if (cityList.length > 0) {
      primaryQueries = cityList.flatMap((city) => [`${target} ${city}`, `${target} site officiel ${city}`]);
    } else {
      primaryQueries = [target, `${target} site officiel`];
    }
    fallbackQueries = cityList.length > 0
      ? cityList.flatMap((city) => [`${target} ${city}`, target])
      : [target];
  } else {
    const query = (body.query ?? "").trim();
    if (!query) {
      return NextResponse.json(
        { error: "Décrivez votre cible ou saisissez une recherche libre." },
        { status: 400 }
      );
    }
    label = query;
    primaryQueries = [query];
    fallbackQueries = [query.replace(/site officiel/gi, "").trim(), query.split(" ").slice(0, 3).join(" ")];
  }

  const tried: string[] = [];
  const apiErrors: string[] = [];
  try {
    const perQuery = Math.ceil(limit / Math.min(primaryQueries.length, 6)) + 2;
    const round1 = await runQueries(primaryQueries, perQuery);
    tried.push(...primaryQueries);
    apiErrors.push(...round1.errors);
    const part1 = partition(round1.sites);
    let sites = pickSites(part1, limit);

    if (sites.length < Math.min(limit, 3)) {
      const round2 = await runQueries(fallbackQueries, Math.ceil(limit / 2));
      tried.push(...fallbackQueries);
      apiErrors.push(...round2.errors);
      const part2 = partition(round2.sites);
      for (const [domain, site] of part2.direct) {
        if (!part1.direct.has(domain) && !part1.aggregator.has(domain)) part1.direct.set(domain, site);
      }
      for (const [domain, site] of part2.aggregator) {
        if (!part1.direct.has(domain) && !part1.aggregator.has(domain)) part1.aggregator.set(domain, site);
      }
      sites = pickSites(part1, limit);
    }

    if (sites.length === 0) {
      if (apiErrors.length > 0) {
        const unique = [...new Set(apiErrors)].slice(0, 3).join(" | ");
        return NextResponse.json(
          { error: `Recherche impossible: ${unique}` },
          { status: 502 }
        );
      }
      return NextResponse.json({
        sites,
        queries: tried,
        error: `Aucun site trouvé pour « ${label} ». Requêtes essayées : ${tried
          .slice(0, 6)
          .join(" · ")}. Essayez une formulation plus large ou une autre zone.`,
      });
    }

    return NextResponse.json({
      sites,
      queries: tried,
      aggregator_count: sites.filter((s) => s.aggregator).length,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Erreur inconnue";
    return NextResponse.json({ error: `Recherche impossible: ${message}` }, { status: 502 });
  }
}
