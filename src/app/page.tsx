"use client";

import { useEffect, useMemo, useState } from "react";
import type {
  EmailVerification,
  EnrichResponseBody,
  Prospect,
  ProspectStatus,
  SearchSite,
  SocialNetwork,
} from "@/lib/types";
import { STATUS_LABELS } from "@/lib/types";
import { METIERS } from "@/lib/metiers";

const STATUS_ORDER: ProspectStatus[] = ["nouveau", "contacte", "gagne", "perdu"];

const STATUS_STYLES: Record<ProspectStatus, string> = {
  nouveau: "bg-blue-100 text-blue-800 dark:bg-blue-950 dark:text-blue-300",
  contacte: "bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300",
  gagne: "bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300",
  perdu: "bg-zinc-200 text-zinc-600 dark:bg-zinc-800 dark:text-zinc-400",
};

function scoreStyle(score: number | null): string {
  if (score === null) return "text-zinc-400 dark:text-zinc-600";
  if (score >= 70) return "text-emerald-600 dark:text-emerald-400 font-semibold";
  if (score >= 40) return "text-amber-600 dark:text-amber-400 font-semibold";
  return "text-red-600 dark:text-red-400 font-semibold";
}

function auditStyle(score: number | null): string {
  if (score === null) return "bg-zinc-100 text-zinc-500 dark:bg-zinc-800 dark:text-zinc-400";
  if (score >= 80) return "bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300";
  if (score >= 55) return "bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300";
  return "bg-red-100 text-red-800 dark:bg-red-950 dark:text-red-300";
}

function relanceInfo(p: Prospect): { label: string; urgent: boolean } | null {
  if (p.status !== "contacte" || !p.last_contact_at) return null;
  const days = Math.floor((Date.now() - new Date(p.last_contact_at).getTime()) / 86400000);
  if (days >= 7) return { label: `Relance J+7 à faire (${days} j)`, urgent: true };
  if (days >= 3) return { label: `Relance J+3 à faire (${days} j)`, urgent: false };
  return null;
}

type AuditKey = "audit" | "social" | "ads";

function auditPriority(offer: string): AuditKey[] {
  const o = offer.toLowerCase();
  if (/(réseau|reseau|social|community|commun|instagram|facebook|contenu|moderat)/.test(o)) {
    return ["social", "audit", "ads"];
  }
  if (/(pub|publicité|publicite|ads|trafic|traffic|campagne|seo|referencement)/.test(o)) {
    return ["ads", "audit", "social"];
  }
  return ["audit", "social", "ads"];
}

function Spinner({ className }: { className?: string }) {
  return (
    <svg className={`animate-spin ${className ?? ""}`} viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
      <path
        className="opacity-75"
        fill="currentColor"
        d="M4 12a8 8 0 018-8v4a4 4 0 00-4 4H4z"
      />
    </svg>
  );
}

export default function Home() {
  const [mode, setMode] = useState<"cible" | "libre">("cible");
  const [metierId, setMetierId] = useState<string | null>(null);
  const [target, setTarget] = useState("");
  const [city, setCity] = useState("");
  const [query, setQuery] = useState("");
  const [offer, setOffer] = useState("");
  const [limit, setLimit] = useState(10);
  const [running, setRunning] = useState(false);
  const [progress, setProgress] = useState<{ done: number; total: number; label: string } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [prospects, setProspects] = useState<Prospect[]>([]);
  const [statusFilter, setStatusFilter] = useState<"tous" | ProspectStatus>("tous");
  const [textFilter, setTextFilter] = useState("");
  const [sortBy, setSortBy] = useState<"score" | "audit" | "relances">("score");
  const [selected, setSelected] = useState<Prospect | null>(null);
  const [deepLoading, setDeepLoading] = useState<SocialNetwork | null>(null);
  const [deepError, setDeepError] = useState<string | null>(null);
  const [msgLoading, setMsgLoading] = useState(false);
  const [msgError, setMsgError] = useState<string | null>(null);
  const [msgChannel, setMsgChannel] = useState<"email" | "instagram" | "linkedin" | "phone">("email");
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [emailChecks, setEmailChecks] = useState<Record<string, EmailVerification>>({});

  function copyText(text: string, key: string) {
    navigator.clipboard.writeText(text);
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(null), 2000);
  }

  async function generateMessages() {
    if (!selected || msgLoading) return;
    setMsgLoading(true);
    setMsgError(null);
    try {
      const res = await fetch("/api/messages", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ prospect_id: selected.id, offer }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Génération impossible");
      setSelected(data.prospect);
      setProspects((prev) => prev.map((p) => (p.id === data.prospect.id ? data.prospect : p)));
    } catch (err) {
      setMsgError(err instanceof Error ? err.message : "Erreur inconnue");
    } finally {
      setMsgLoading(false);
    }
  }

  async function analyzeSocial(network: SocialNetwork) {
    if (!selected || deepLoading) return;
    setDeepLoading(network);
    setDeepError(null);
    try {
      const res = await fetch("/api/social-deep", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ prospect_id: selected.id, network }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Analyse impossible");
      setSelected(data.prospect);
      setProspects((prev) => prev.map((p) => (p.id === data.prospect.id ? data.prospect : p)));
    } catch (err) {
      setDeepError(err instanceof Error ? err.message : "Erreur inconnue");
    } finally {
      setDeepLoading(null);
    }
  }

  const [profileLoaded, setProfileLoaded] = useState(false);

  useEffect(() => {
    const savedOffer = localStorage.getItem("pf_offer");
    const savedTarget = localStorage.getItem("pf_target");
    Promise.resolve().then(() => {
      if (savedOffer !== null) setOffer(savedOffer);
      if (savedTarget !== null) setTarget(savedTarget);
      setProfileLoaded(true);
    });
  }, []);

  useEffect(() => {
    if (profileLoaded) localStorage.setItem("pf_offer", offer);
  }, [offer, profileLoaded]);

  useEffect(() => {
    if (profileLoaded) localStorage.setItem("pf_target", target);
  }, [target, profileLoaded]);

  useEffect(() => {
    fetch("/api/prospects")
      .then((res) => (res.ok ? res.json() : { prospects: [] }))
      .then((data) => setProspects(data.prospects));
  }, []);

  useEffect(() => {
    if (!selected) return;
    for (const email of selected.emails) {
      if (emailChecks[email]) continue;
      fetch(`/api/verify-email?email=${encodeURIComponent(email)}`)
        .then((res) => (res.ok ? res.json() : null))
        .then((v) => {
          if (v?.email) setEmailChecks((prev) => ({ ...prev, [v.email]: v }));
        });
    }
  }, [selected, emailChecks]);

  async function runSearch(e: React.FormEvent) {
    e.preventDefault();
    const hasInput = mode === "cible" ? Boolean(target.trim() || metierId) : Boolean(query.trim());
    if (!hasInput || running) return;
    setRunning(true);
    setError(null);
    setProgress({ done: 0, total: limit, label: "Recherche des entreprises..." });

    try {
      const cities = city
        .split(",")
        .map((c) => c.trim())
        .filter(Boolean)
        .slice(0, 3);
      const payload =
        mode === "cible"
          ? { target, metierId: metierId ?? undefined, cities, city, limit, offer }
          : { query, limit, offer };
      const searchRes = await fetch("/api/search", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const searchData = await searchRes.json();
      if (!searchRes.ok) throw new Error(searchData.error || "Recherche impossible");
      const sites: SearchSite[] = searchData.sites;
      if (sites.length === 0) {
        setError(
          `${searchData.error || "Aucun site trouvé pour cette recherche."}${
            searchData.queries?.length
              ? ` — Requêtes essayées : ${searchData.queries.slice(0, 4).join(" · ")}`
              : ""
          }`
        );
        setProgress(null);
        return;
      }
      setProgress({
        done: 0,
        total: sites.length,
        label:
          searchData.aggregator_count > 0
            ? `${sites.length} sites trouvés (dont ${searchData.aggregator_count} annuaire(s)/plateforme(s)) — analyse en cours...`
            : `${sites.length} sites trouvés — analyse en cours...`,
      });

      const emailsFound = await analyzeBatch(sites, offer);
      setProgress({
        done: sites.length,
        total: sites.length,
        label: `Terminé : ${emailsFound} prospect(s) avec email sur ${sites.length} sites analysés`,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erreur inconnue");
      setProgress(null);
    } finally {
      setRunning(false);
    }
  }

  async function analyzeBatch(sites: SearchSite[], offer: string): Promise<number> {
    const startRes = await fetch("/api/enrich-batch", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ urls: sites.map((s) => s.url), offer }),
    });
    if (!startRes.ok) {
      const startData = await startRes.json().catch(() => ({}));
      if (startRes.status === 502) {
        setProgress({ done: 0, total: sites.length, label: "Analyse en lot indisponible : analyse site par site..." });
        return analyzeSequential(sites, offer);
      }
      throw new Error(startData.error || "Analyse impossible");
    }
    const { batch_id }: { batch_id: string } = await startRes.json();

    for (let attempt = 0; attempt < 100; attempt++) {
      await new Promise((resolve) => setTimeout(resolve, 3000));
      const pollRes = await fetch(
        `/api/enrich-batch?batch_id=${encodeURIComponent(batch_id)}&offer=${encodeURIComponent(offer)}`
      );
      const pollData = await pollRes.json();
      if (!pollRes.ok) throw new Error(pollData.error || "Suivi de l'analyse impossible");
      setProgress({
        done: pollData.completed,
        total: pollData.total,
        label: `Analyse en lot : ${pollData.completed}/${pollData.total} sites`,
      });
      if (pollData.done) {
        await refresh();
        return pollData.prospects.filter((p: Prospect) => p.emails.length > 0).length;
      }
    }
    throw new Error("L'analyse en lot a dépassé le temps maximum.");
  }

  async function analyzeSequential(sites: SearchSite[], offer: string): Promise<number> {
    let emailsFound = 0;
    for (let i = 0; i < sites.length; i++) {
      const site = sites[i];
      setProgress({ done: i, total: sites.length, label: `Analyse de ${site.title || site.url}` });
      try {
        const res = await fetch("/api/enrich", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ url: site.url, title: site.title, description: site.description, offer }),
        });
        const data: EnrichResponseBody = await res.json();
        if (res.ok && !data.skipped && data.emails_found) emailsFound++;
      } catch {
        // on continue avec les sites suivants
      }
    }
    await refresh();
    return emailsFound;
  }

  async function refresh() {
    const res = await fetch("/api/prospects");
    if (res.ok) {
      const data = await res.json();
      setProspects(data.prospects);
    }
  }

  async function updateStatus(prospect: Prospect, status: ProspectStatus) {
    const patched: Prospect = { ...prospect, status };
    if (status === "contacte" && !prospect.last_contact_at) {
      patched.last_contact_at = new Date().toISOString();
    }
    setProspects((prev) => prev.map((p) => (p.id === prospect.id ? patched : p)));
    if (selected?.id === prospect.id) setSelected(patched);
    await fetch(`/api/prospects/${prospect.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status }),
    });
  }

  async function markRelance(prospect: Prospect) {
    const now = new Date().toISOString();
    const patched = { ...prospect, last_contact_at: now };
    setProspects((prev) => prev.map((p) => (p.id === prospect.id ? patched : p)));
    setSelected(patched);
    await fetch(`/api/prospects/${prospect.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ last_contact_at: now }),
    });
  }

  async function removeProspect(id: string) {
    setProspects((prev) => prev.filter((p) => p.id !== id));
    if (selected?.id === id) setSelected(null);
    await fetch(`/api/prospects/${id}`, { method: "DELETE" });
  }

  const filtered = useMemo(() => {
    const text = textFilter.trim().toLowerCase();
    const list = prospects.filter((p) => {
      if (statusFilter !== "tous" && p.status !== statusFilter) return false;
      if (!text) return true;
      return (
        p.company_name.toLowerCase().includes(text) ||
        p.domain.toLowerCase().includes(text) ||
        p.emails.some((e) => e.toLowerCase().includes(text))
      );
    });
    if (sortBy === "audit") {
      return [...list].sort((a, b) => (a.audit_score ?? 999) - (b.audit_score ?? 999));
    }
    if (sortBy === "relances") {
      return [...list].sort((a, b) => {
        const ra = relanceInfo(a);
        const rb = relanceInfo(b);
        if (ra && !rb) return -1;
        if (!ra && rb) return 1;
        if (ra && rb) return Number(rb.urgent) - Number(ra.urgent);
        return 0;
      });
    }
    return list;
  }, [prospects, statusFilter, textFilter, sortBy]);

  const stats = useMemo(() => {
    const withEmail = prospects.filter((p) => p.emails.length > 0).length;
    const opportunities = prospects.filter((p) => p.audit_score !== null && p.audit_score < 55).length;
    const socialOpps = prospects.filter((p) => p.social_score !== null && p.social_score < 40).length;
    const adsOpps = prospects.filter((p) => p.ads_score !== null && p.ads_score <= 20).length;
    const relances = prospects.filter((p) => relanceInfo(p) !== null).length;
    const scored = prospects.filter((p) => p.score !== null);
    const avg = scored.length ? Math.round(scored.reduce((s, p) => s + (p.score ?? 0), 0) / scored.length) : null;
    return { total: prospects.length, withEmail, opportunities, socialOpps, adsOpps, relances, avg };
  }, [prospects]);

  const selectedMetier = metierId ? METIERS.find((m) => m.id === metierId) : undefined;
  const auditOrder = auditPriority(offer);

  function copyPitch(pitch: string) {
    copyText(pitch, "pitch");
  }

  return (
    <div className="mx-auto w-full max-w-6xl flex-1 px-4 py-8 sm:px-6">
      <header className="mb-8">
        <h1 className="text-3xl font-bold tracking-tight">Prospect Finder</h1>
        <p className="mt-1 text-sm text-zinc-500 dark:text-zinc-400">
          Trouvez des entreprises à démarcher : contacts, décideurs et sites web à améliorer, en quelques clics.
        </p>
      </header>

      <form
        onSubmit={runSearch}
        className="mb-8 rounded-xl border border-zinc-200 bg-white p-5 shadow-sm dark:border-zinc-800 dark:bg-zinc-900"
      >
        <div className="mb-4 flex gap-2">
          <button
            type="button"
            onClick={() => setMode("cible")}
            className={`rounded-lg px-3 py-1.5 text-sm font-medium ${
              mode === "cible"
                ? "bg-blue-600 text-white"
                : "bg-zinc-100 text-zinc-600 hover:bg-zinc-200 dark:bg-zinc-800 dark:text-zinc-300 dark:hover:bg-zinc-700"
            }`}
          >
            Ma cible
          </button>
          <button
            type="button"
            onClick={() => setMode("libre")}
            className={`rounded-lg px-3 py-1.5 text-sm font-medium ${
              mode === "libre"
                ? "bg-blue-600 text-white"
                : "bg-zinc-100 text-zinc-600 hover:bg-zinc-200 dark:bg-zinc-800 dark:text-zinc-300 dark:hover:bg-zinc-700"
            }`}
          >
            Recherche libre
          </button>
        </div>

        {mode === "cible" ? (
          <div className="grid gap-4 sm:grid-cols-[1fr_auto]">
            <div className="space-y-4">
              <div>
                <label htmlFor="target" className="mb-1 block text-sm font-medium">
                  Quelles entreprises voulez-vous cibler ?
                </label>
                <input
                  id="target"
                  value={target}
                  onChange={(e) => {
                    const v = e.target.value;
                    setTarget(v);
                    setMetierId(METIERS.find((m) => m.label.toLowerCase() === v.trim().toLowerCase())?.id ?? null);
                  }}
                  placeholder="Décrivez librement vos cibles : ex. restaurants, cliniques dentaires, PME industrielles, boutiques e-commerce de mode..."
                  className="w-full rounded-lg border border-zinc-300 bg-transparent px-3 py-2 text-sm outline-none focus:border-blue-500 dark:border-zinc-700"
                  disabled={running}
                />
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {METIERS.map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => {
                        setTarget(m.label);
                        setMetierId(m.id);
                      }}
                      disabled={running}
                      title={m.description}
                      className={`rounded-full border px-2.5 py-1 text-xs transition ${
                        metierId === m.id
                          ? "border-blue-600 bg-blue-50 font-medium dark:bg-blue-950"
                          : "border-zinc-200 hover:border-blue-300 hover:bg-zinc-50 dark:border-zinc-700 dark:hover:bg-zinc-800"
                      } ${running ? "cursor-not-allowed opacity-60" : ""}`}
                    >
                      <span className="mr-1">{m.emoji}</span>
                      {m.label}
                    </button>
                  ))}
                </div>
                <p className="mt-1 text-xs text-zinc-400">
                  Décrivez vos cibles avec vos mots : l&apos;app génère les requêtes de recherche les plus efficaces
                  (par IA si votre clé Mistral est configurée, sinon avec des variantes automatiques).
                </p>
              </div>
              <div>
                <label htmlFor="city" className="mb-1 block text-sm font-medium">
                  Ville ou zone
                </label>
                <input
                  id="city"
                  value={city}
                  onChange={(e) => setCity(e.target.value)}
                  placeholder="ex: Bordeaux — ou plusieurs villes : Bordeaux, Lyon, Nantes"
                  className="w-full rounded-lg border border-zinc-300 bg-transparent px-3 py-2 text-sm outline-none focus:border-blue-500 dark:border-zinc-700"
                  disabled={running}
                />
                <p className="mt-1 text-xs text-zinc-400">
                  Plusieurs villes séparées par des virgules (3 max) : une recherche ciblée par ville.
                </p>
              </div>
            </div>
            <div className="flex flex-col justify-between gap-3 sm:items-end">
              <div>
                <label htmlFor="limit-metier" className="mb-1 block text-sm font-medium">
                  Nb de sites
                </label>
                <input
                  id="limit-metier"
                  type="number"
                  min={1}
                  max={20}
                  value={limit}
                  onChange={(e) => setLimit(Number(e.target.value))}
                  className="w-24 rounded-lg border border-zinc-300 bg-transparent px-3 py-2 text-sm outline-none focus:border-blue-500 dark:border-zinc-700"
                  disabled={running}
                />
              </div>
              <button
                type="submit"
                disabled={running || (!target.trim() && !metierId)}
                className="flex items-center gap-2 rounded-lg bg-blue-600 px-5 py-2 text-sm font-semibold text-white hover:bg-blue-500 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {running && <Spinner className="h-4 w-4" />}
                {running ? "Recherche..." : "Trouver des prospects"}
              </button>
            </div>
          </div>
        ) : (
          <div className="grid gap-4 sm:grid-cols-[1fr_auto]">
            <div className="space-y-4">
              <div>
                <label htmlFor="query" className="mb-1 block text-sm font-medium">
                  Recherche libre
                </label>
                <input
                  id="query"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="ex: agences immobilières à Bordeaux, cabinets dentaires Paris..."
                  className="w-full rounded-lg border border-zinc-300 bg-transparent px-3 py-2 text-sm outline-none focus:border-blue-500 dark:border-zinc-700"
                  disabled={running}
                />
              </div>
            </div>
            <div className="flex flex-col justify-between gap-3 sm:items-end">
              <div>
                <label htmlFor="limit-libre" className="mb-1 block text-sm font-medium">
                  Nb de sites
                </label>
                <input
                  id="limit-libre"
                  type="number"
                  min={1}
                  max={20}
                  value={limit}
                  onChange={(e) => setLimit(Number(e.target.value))}
                  className="w-24 rounded-lg border border-zinc-300 bg-transparent px-3 py-2 text-sm outline-none focus:border-blue-500 dark:border-zinc-700"
                  disabled={running}
                />
              </div>
              <button
                type="submit"
                disabled={running || !query.trim()}
                className="flex items-center gap-2 rounded-lg bg-blue-600 px-5 py-2 text-sm font-semibold text-white hover:bg-blue-500 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {running && <Spinner className="h-4 w-4" />}
                {running ? "Recherche..." : "Lancer la recherche"}
              </button>
            </div>
          </div>
        )}

        <div className="mt-4 border-t border-zinc-100 pt-4 dark:border-zinc-800">
          <label htmlFor="offer" className="mb-1 block text-sm font-medium">
            Votre offre <span className="font-normal text-zinc-500">(votre métier : pilote le score, les accroches et l&apos;audit prioritaire)</span>
          </label>
          <input
            id="offer"
            value={offer}
            onChange={(e) => setOffer(e.target.value)}
            placeholder="ex: refonte de sites web pour commerces locaux, création de logos, SEO..."
            className="w-full rounded-lg border border-zinc-300 bg-transparent px-3 py-2 text-sm outline-none focus:border-blue-500 dark:border-zinc-700"
            disabled={running}
          />
        </div>

        {progress && (
          <div className="fade-up mt-4">
            <div className="mb-1 flex items-center justify-between text-xs text-zinc-500 dark:text-zinc-400">
              <span className="flex items-center gap-2">
                <Spinner className="h-3.5 w-3.5 text-blue-600 dark:text-blue-400" />
                <span className="truncate">{progress.label}</span>
              </span>
              <span>
                {progress.done}/{progress.total}
              </span>
            </div>
            <div className="h-2 overflow-hidden rounded-full bg-zinc-200 dark:bg-zinc-800">
              <div
                className={`h-full rounded-full bg-blue-600 transition-all duration-500 progress-stripes ${
                  progress.done >= progress.total && progress.total > 0 ? "opacity-0" : ""
                }`}
                style={{ width: `${progress.total ? Math.max((progress.done / progress.total) * 100, 4) : 4}%` }}
              />
            </div>
          </div>
        )}

        {error && (
          <p className="mt-4 rounded-lg bg-red-100 px-3 py-2 text-sm text-red-700 dark:bg-red-950 dark:text-red-300">
            {error}
          </p>
        )}

        {mode === "cible" && !running && (
          <p className="mt-3 text-xs text-zinc-500 dark:text-zinc-400">
            {selectedMetier
              ? `Cible prédéfinie « ${selectedMetier.label} » : requêtes spécialisées + audit orienté ${selectedMetier.auditFocus.slice(0, 2).join(" et ")}.`
              : "Cible personnalisée : chaque site trouvé est audité (site web, réseaux sociaux, publicité) et l'audit le plus pertinent pour votre offre est mis en avant."}
          </p>
        )}
      </form>

      <div className="mb-4 flex flex-wrap items-center gap-3">
        <span className="text-sm text-zinc-500 dark:text-zinc-400">
          {stats.total} prospect(s) · {stats.withEmail} avec email · {stats.relances} relance(s) à faire ·{" "}
          {stats.opportunities} site(s) à retravailler ·{" "}
          {stats.socialOpps} sans réseaux sociaux actifs · {stats.adsOpps} sans publicité tracking
          {stats.avg !== null && ` · score moyen ${stats.avg}/100`}
        </span>
        <div className="ml-auto flex flex-wrap items-center gap-2">
          <input
            value={textFilter}
            onChange={(e) => setTextFilter(e.target.value)}
            placeholder="Filtrer..."
            className="rounded-lg border border-zinc-300 bg-transparent px-3 py-1.5 text-sm outline-none focus:border-blue-500 dark:border-zinc-700"
          />
          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as "score" | "audit")}
            className="rounded-lg border border-zinc-300 bg-transparent px-3 py-1.5 text-sm outline-none focus:border-blue-500 dark:border-zinc-700"
          >
            <option value="score">Tri : score IA</option>
            <option value="audit">Tri : sites à retravailler</option>
            <option value="relances">Tri : relances à faire</option>
          </select>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as "tous" | ProspectStatus)}
            className="rounded-lg border border-zinc-300 bg-transparent px-3 py-1.5 text-sm outline-none focus:border-blue-500 dark:border-zinc-700"
          >
            <option value="tous">Tous les statuts</option>
            {STATUS_ORDER.map((s) => (
              <option key={s} value={s}>
                {STATUS_LABELS[s]}
              </option>
            ))}
          </select>
          <a
            href="/api/export"
            className="rounded-lg border border-zinc-300 px-3 py-1.5 text-sm font-medium hover:bg-zinc-100 dark:border-zinc-700 dark:hover:bg-zinc-800"
          >
            Export CSV
          </a>
        </div>
      </div>

      {running ? (
        <div className="fade-up space-y-2" aria-hidden="true">
          {[0, 1, 2].map((i) => (
            <div
              key={i}
              className="flex h-16 items-center gap-4 rounded-xl border border-zinc-200 bg-white px-4 dark:border-zinc-800 dark:bg-zinc-900"
              style={{ animation: `fade-up 0.4s ease-out ${i * 0.12}s both` }}
            >
              <div className="h-8 w-8 animate-pulse rounded-full bg-zinc-200 dark:bg-zinc-800" />
              <div className="flex-1 space-y-2">
                <div className="h-3 w-1/3 animate-pulse rounded bg-zinc-200 dark:bg-zinc-800" />
                <div className="h-3 w-1/2 animate-pulse rounded bg-zinc-100 dark:bg-zinc-800/60" />
              </div>
              <div className="h-6 w-24 animate-pulse rounded bg-zinc-200 dark:bg-zinc-800" />
            </div>
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <div className="rounded-xl border border-dashed border-zinc-300 p-10 text-center text-sm text-zinc-500 dark:border-zinc-700 dark:text-zinc-400">
          Aucun prospect pour l&apos;instant. Décrivez vos cibles ci-dessus pour remplir votre pipeline.
        </div>
      ) : (
        <div className="overflow-x-auto rounded-xl border border-zinc-200 bg-white shadow-sm dark:border-zinc-800 dark:bg-zinc-900">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-zinc-200 text-left text-xs uppercase tracking-wide text-zinc-500 dark:border-zinc-800 dark:text-zinc-400">
                <th className="px-4 py-3">Score IA</th>
                <th className="px-4 py-3">Entreprise</th>
                <th className="px-4 py-3">Contact</th>
                <th className="px-4 py-3">Audits</th>
                <th className="px-4 py-3">Statut</th>
                <th className="px-4 py-3"></th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((p) => {
                const badgeList: {
                  key: AuditKey;
                  label: string;
                  score: number | null;
                  issues: string[];
                  opp: boolean;
                  oppTitle: string;
                }[] = [
                  {
                    key: "audit",
                    label: p.audit_score !== null ? `Site ${p.audit_score}/100` : "Site non audité",
                    score: p.audit_score,
                    issues: p.audit_issues,
                    opp: p.audit_score !== null && p.audit_score < 55,
                    oppTitle: "Site à retravailler : bonne opportunité",
                  },
                  {
                    key: "social",
                    label: p.social_score !== null ? `Social ${p.social_score}/100` : "Social non audité",
                    score: p.social_score,
                    issues: p.social_issues,
                    opp: p.social_score !== null && p.social_score < 40,
                    oppTitle: "Peu ou pas de réseaux sociaux : opportunité community management",
                  },
                  {
                    key: "ads",
                    label: p.ads_score !== null ? `Pub ${p.ads_score}/100` : "Pub non audité",
                    score: p.ads_score,
                    issues: p.ads_issues,
                    opp: p.ads_score !== null && p.ads_score <= 20,
                    oppTitle: "Aucun tracking publicitaire détecté : opportunité traffic manager",
                  },
                ];
                const badges = [...badgeList].sort(
                  (a, b) => auditOrder.indexOf(a.key) - auditOrder.indexOf(b.key)
                );
                return (
                  <tr key={p.id} className="border-b border-zinc-100 last:border-0 dark:border-zinc-800">
                    <td className="px-4 py-3">
                      <span className={scoreStyle(p.score)}>{p.score !== null ? `${p.score}` : "—"}</span>
                    </td>
                    <td className="px-4 py-3">
                      <div className="font-medium">{p.company_name}</div>
                      <a
                        href={p.website}
                        target="_blank"
                        rel="noreferrer"
                        className="text-xs text-blue-600 hover:underline dark:text-blue-400"
                      >
                        {p.domain}
                      </a>
                    </td>
                    <td className="px-4 py-3">
                      {p.emails.length > 0 ? (
                        <a href={`mailto:${p.emails[0]}`} className="text-xs hover:underline">
                          {p.emails[0]}
                        </a>
                      ) : (
                        <span className="text-xs text-zinc-400">—</span>
                      )}
                      {p.emails.length > 1 && (
                        <span className="ml-1 text-xs text-zinc-400">+{p.emails.length - 1}</span>
                      )}
                      {p.phones[0] && (
                        <div className="text-xs text-zinc-500 dark:text-zinc-400">{p.phones[0]}</div>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex flex-col gap-1">
                        {badges.map((badge, index) => (
                          <span
                            key={badge.key}
                            title={badge.issues.join("\n")}
                            className={`inline-flex w-fit items-center gap-1 rounded-md px-2 py-0.5 text-xs font-medium ${auditStyle(badge.score)} ${index === 0 ? "ring-1 ring-blue-400" : ""}`}
                          >
                            {index === 0 && <span title="Audit le plus pertinent pour votre offre">⭐</span>}
                            {badge.label}
                            {badge.opp && <span title={badge.oppTitle}>🎯</span>}
                          </span>
                        ))}
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <select
                        value={p.status}
                        onChange={(e) => updateStatus(p, e.target.value as ProspectStatus)}
                        className={`rounded-md px-2 py-1 text-xs font-medium outline-none ${STATUS_STYLES[p.status]}`}
                      >
                        {STATUS_ORDER.map((s) => (
                          <option key={s} value={s}>
                            {STATUS_LABELS[s]}
                          </option>
                        ))}
                      </select>
                      {(() => {
                        const relance = relanceInfo(p);
                        if (!relance) return null;
                        return (
                          <div
                            className={`mt-1 rounded-md px-2 py-0.5 text-xs font-medium ${
                              relance.urgent
                                ? "bg-red-100 text-red-800 dark:bg-red-950 dark:text-red-300"
                                : "bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300"
                            }`}
                          >
                            ⏰ {relance.label}
                          </div>
                        );
                      })()}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <button
                        onClick={() => setSelected(p)}
                        className="rounded-md px-2 py-1 text-xs font-medium text-blue-600 hover:bg-blue-50 dark:text-blue-400 dark:hover:bg-blue-950"
                      >
                        Détails
                      </button>
                      <button
                        onClick={() => removeProspect(p.id)}
                        className="rounded-md px-2 py-1 text-xs text-zinc-400 hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-950"
                      >
                        Supprimer
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {selected && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          onClick={() => setSelected(null)}
        >
          <div
            className="max-h-[85vh] w-full max-w-2xl overflow-y-auto rounded-2xl bg-white p-6 shadow-xl dark:bg-zinc-900"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-4 flex items-start justify-between">
              <div>
                <h2 className="text-xl font-bold">{selected.company_name}</h2>
                <a
                  href={selected.website}
                  target="_blank"
                  rel="noreferrer"
                  className="text-sm text-blue-600 hover:underline dark:text-blue-400"
                >
                  {selected.domain}
                </a>
              </div>
              <div className="text-right">
                <div className={`text-2xl ${scoreStyle(selected.score)}`}>
                  {selected.score !== null ? `${selected.score}/100` : "Non scoré"}
                </div>
                <div className="text-xs text-zinc-500">score IA</div>
              </div>
            </div>

            {selected.description && (
              <p className="mb-4 text-sm text-zinc-600 dark:text-zinc-300">{selected.description}</p>
            )}

            {selected.pitch && (
              <div className="mb-4 rounded-lg border border-blue-200 bg-blue-50 p-4 dark:border-blue-900 dark:bg-blue-950">
                <div className="mb-2 flex items-center justify-between">
                  <h3 className="text-xs font-semibold uppercase tracking-wide text-blue-700 dark:text-blue-300">
                    Accroche personnalisée
                  </h3>
                  <button
                    onClick={() => copyPitch(selected.pitch!)}
                    className="text-xs font-medium text-blue-600 hover:underline dark:text-blue-400"
                  >
                    {copiedKey === "pitch" ? "Copié !" : "Copier"}
                  </button>
                </div>
                <p className="text-sm">{selected.pitch}</p>
              </div>
            )}

            <div className="mb-4 grid gap-4 sm:grid-cols-3">
              <div className="rounded-lg border border-zinc-200 p-4 dark:border-zinc-800">
                <div className="mb-2 flex items-center justify-between">
                  <h3 className="text-xs font-semibold uppercase tracking-wide text-zinc-500">Site web</h3>
                  <span className={`rounded-md px-2 py-0.5 text-xs font-semibold ${auditStyle(selected.audit_score)}`}>
                    {selected.audit_score !== null ? `${selected.audit_score}/100` : "N/A"}
                  </span>
                </div>
                {selected.audit_issues.length > 0 ? (
                  <ul className="list-inside list-disc text-xs text-zinc-600 dark:text-zinc-300">
                    {selected.audit_issues.map((issue) => (
                      <li key={issue}>{issue}</li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-xs text-zinc-500 dark:text-zinc-400">Aucun problème détecté.</p>
                )}
              </div>
              <div className="rounded-lg border border-zinc-200 p-4 dark:border-zinc-800">
                <div className="mb-2 flex items-center justify-between">
                  <h3 className="text-xs font-semibold uppercase tracking-wide text-zinc-500">Réseaux sociaux</h3>
                  <span className={`rounded-md px-2 py-0.5 text-xs font-semibold ${auditStyle(selected.social_score)}`}>
                    {selected.social_score !== null ? `${selected.social_score}/100` : "N/A"}
                  </span>
                </div>
                {selected.social_issues.length > 0 ? (
                  <ul className="list-inside list-disc text-xs text-zinc-600 dark:text-zinc-300">
                    {selected.social_issues.map((issue) => (
                      <li key={issue}>{issue}</li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-xs text-zinc-500 dark:text-zinc-400">Présence sociale complète.</p>
                )}
              </div>
              <div className="rounded-lg border border-zinc-200 p-4 dark:border-zinc-800">
                <div className="mb-2 flex items-center justify-between">
                  <h3 className="text-xs font-semibold uppercase tracking-wide text-zinc-500">Publicité</h3>
                  <span className={`rounded-md px-2 py-0.5 text-xs font-semibold ${auditStyle(selected.ads_score)}`}>
                    {selected.ads_score !== null ? `${selected.ads_score}/100` : "N/A"}
                  </span>
                </div>
                {selected.ads_pixels.length > 0 ? (
                  <div className="mb-2 flex flex-wrap gap-1">
                    {selected.ads_pixels.map((pixel) => (
                      <span key={pixel} className="rounded-md bg-zinc-100 px-2 py-0.5 text-xs dark:bg-zinc-800">
                        {pixel}
                      </span>
                    ))}
                  </div>
                ) : (
                  <p className="mb-2 text-xs text-zinc-500 dark:text-zinc-400">Aucun pixel détecté.</p>
                )}
                {selected.ads_issues.length > 0 && (
                  <ul className="list-inside list-disc text-xs text-zinc-600 dark:text-zinc-300">
                    {selected.ads_issues.map((issue) => (
                      <li key={issue}>{issue}</li>
                    ))}
                  </ul>
                )}
              </div>
            </div>

            <div className="mb-4 rounded-lg border border-zinc-200 p-4 dark:border-zinc-800">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-xs font-semibold uppercase tracking-wide text-zinc-500">
                  Messages prêts à copier
                </h3>
                {selected.messages && (
                  <button
                    onClick={generateMessages}
                    disabled={msgLoading}
                    className="text-xs font-medium text-blue-600 hover:underline disabled:opacity-50 dark:text-blue-400"
                  >
                    {msgLoading ? "Génération..." : "Régénérer"}
                  </button>
                )}
              </div>

              {!selected.messages ? (
                <div className="text-sm text-zinc-500 dark:text-zinc-400">
                  <p className="mb-3">
                    Générez par IA une séquence complète : email avec objet et 2 relances, DM Instagram et LinkedIn
                    avec relance, script d&apos;appel — personnalisés avec votre offre et les audits de ce prospect.
                  </p>
                  <button
                    onClick={generateMessages}
                    disabled={msgLoading}
                    className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-500 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    {msgLoading ? "Génération en cours..." : "Générer les messages (IA)"}
                  </button>
                </div>
              ) : (
                <>
                  <div className="mb-3 flex flex-wrap gap-2">
                    {(
                      [
                        ["email", "Email"],
                        ["instagram", "Instagram"],
                        ["linkedin", "LinkedIn"],
                        ["phone", "Appel"],
                      ] as const
                    ).map(([value, label]) => (
                      <button
                        key={value}
                        type="button"
                        onClick={() => setMsgChannel(value)}
                        className={`rounded-lg px-3 py-1.5 text-xs font-medium ${
                          msgChannel === value
                            ? "bg-blue-600 text-white"
                            : "bg-zinc-100 text-zinc-600 hover:bg-zinc-200 dark:bg-zinc-800 dark:text-zinc-300 dark:hover:bg-zinc-700"
                        }`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>

                  <div className="space-y-3">
                    {msgChannel === "email" &&
                      (
                        [
                          ["Email — 1er contact", selected.messages.email.initial],
                          ["Email — relance J+3", selected.messages.email.relance_j3],
                          ["Email — relance J+7", selected.messages.email.relance_j7],
                        ] as const
                      ).map(([label, msg]) => (
                        <div key={label} className="rounded-lg bg-zinc-50 p-3 dark:bg-zinc-800">
                          <div className="mb-2 flex items-center justify-between">
                            <span className="text-xs font-semibold text-zinc-500">{label}</span>
                            <span className="flex gap-2">
                              {label.includes("relance") && (
                                <button
                                  onClick={() => markRelance(selected)}
                                  className="text-xs font-medium text-emerald-600 hover:underline dark:text-emerald-400"
                                >
                                  Marquer comme relancé
                                </button>
                              )}
                              <button
                                onClick={() =>
                                  copyText(`Objet : ${msg.subject ?? ""}\n\n${msg.text}`, `email-${label}`)
                                }
                                className="text-xs font-medium text-blue-600 hover:underline dark:text-blue-400"
                              >
                                {copiedKey === `email-${label}` ? "Copié !" : "Copier"}
                              </button>
                            </span>
                          </div>
                          {msg.subject && (
                            <p className="mb-1 text-sm font-medium">Objet : {msg.subject}</p>
                          )}
                          <p className="whitespace-pre-wrap text-sm text-zinc-600 dark:text-zinc-300">{msg.text}</p>
                        </div>
                      ))}

                    {msgChannel === "instagram" &&
                      (
                        [
                          ["DM Instagram — 1er contact", selected.messages.instagram.initial],
                          ["DM Instagram — relance J+3", selected.messages.instagram.relance_j3],
                        ] as const
                      ).map(([label, msg]) => (
                        <div key={label} className="rounded-lg bg-zinc-50 p-3 dark:bg-zinc-800">
                          <div className="mb-2 flex items-center justify-between">
                            <span className="text-xs font-semibold text-zinc-500">{label}</span>
                            <span className="flex gap-2">
                              {label.includes("relance") && (
                                <button
                                  onClick={() => markRelance(selected)}
                                  className="text-xs font-medium text-emerald-600 hover:underline dark:text-emerald-400"
                                >
                                  Marquer comme relancé
                                </button>
                              )}
                              <button
                                onClick={() => copyText(msg.text, `ig-${label}`)}
                                className="text-xs font-medium text-blue-600 hover:underline dark:text-blue-400"
                              >
                                {copiedKey === `ig-${label}` ? "Copié !" : "Copier"}
                              </button>
                            </span>
                          </div>
                          <p className="whitespace-pre-wrap text-sm text-zinc-600 dark:text-zinc-300">{msg.text}</p>
                        </div>
                      ))}

                    {msgChannel === "linkedin" &&
                      (
                        [
                          ["Message LinkedIn — 1er contact", selected.messages.linkedin.initial],
                          ["Message LinkedIn — relance J+3", selected.messages.linkedin.relance_j3],
                        ] as const
                      ).map(([label, msg]) => (
                        <div key={label} className="rounded-lg bg-zinc-50 p-3 dark:bg-zinc-800">
                          <div className="mb-2 flex items-center justify-between">
                            <span className="text-xs font-semibold text-zinc-500">{label}</span>
                            <span className="flex gap-2">
                              {label.includes("relance") && (
                                <button
                                  onClick={() => markRelance(selected)}
                                  className="text-xs font-medium text-emerald-600 hover:underline dark:text-emerald-400"
                                >
                                  Marquer comme relancé
                                </button>
                              )}
                              <button
                                onClick={() => copyText(msg.text, `li-${label}`)}
                                className="text-xs font-medium text-blue-600 hover:underline dark:text-blue-400"
                              >
                                {copiedKey === `li-${label}` ? "Copié !" : "Copier"}
                              </button>
                            </span>
                          </div>
                          <p className="whitespace-pre-wrap text-sm text-zinc-600 dark:text-zinc-300">{msg.text}</p>
                        </div>
                      ))}

                    {msgChannel === "phone" && (
                      <div className="rounded-lg bg-zinc-50 p-3 dark:bg-zinc-800">
                        <div className="mb-2 flex items-center justify-between">
                          <span className="text-xs font-semibold text-zinc-500">Script d&apos;appel</span>
                          <button
                            onClick={() => copyText(selected.messages!.phone.initial.text, "phone")}
                            className="text-xs font-medium text-blue-600 hover:underline dark:text-blue-400"
                          >
                            {copiedKey === "phone" ? "Copié !" : "Copier"}
                          </button>
                        </div>
                        <p className="whitespace-pre-wrap text-sm text-zinc-600 dark:text-zinc-300">
                          {selected.messages.phone.initial.text}
                        </p>
                      </div>
                    )}
                  </div>
                  <p className="mt-3 text-xs text-zinc-400">
                    Séquence générée le {new Date(selected.messages.generated_at).toLocaleDateString("fr-FR")} avec
                    l&apos;offre : {selected.messages.offer_used || "non précisée"}
                  </p>
                </>
              )}

              {msgError && (
                <p className="mt-3 rounded-md bg-red-100 px-3 py-2 text-xs text-red-700 dark:bg-red-950 dark:text-red-300">
                  {msgError}
                </p>
              )}
            </div>

            <div className="mb-4 rounded-lg border border-zinc-200 p-4 dark:border-zinc-800">
              <h3 className="mb-3 text-xs font-semibold uppercase tracking-wide text-zinc-500">
                Analyse approfondie des réseaux sociaux
              </h3>
              <div className="grid gap-3 sm:grid-cols-2">
                {(["instagram", "facebook"] as const).map((network) => {
                  const deep = selected.social_deep.find((d) => d.network === network);
                  const hasProfile = Boolean(selected.socials[network]);
                  return (
                    <div key={network} className="rounded-lg border border-zinc-100 p-3 dark:border-zinc-800">
                      <div className="mb-2 flex items-center justify-between">
                        <span className="text-sm font-medium capitalize">{network}</span>
                        {deep?.score != null && (
                          <span className={`rounded-md px-2 py-0.5 text-xs font-semibold ${auditStyle(deep.score)}`}>
                            {deep.score}/100
                          </span>
                        )}
                      </div>
                      {deep ? (
                        <dl className="space-y-1 text-xs text-zinc-600 dark:text-zinc-300">
                          {deep.account_name && <div className="font-medium text-sm">{deep.account_name}</div>}
                          {deep.followers && (
                            <div>
                              <dt className="inline font-medium">Abonnés : </dt>
                              <dd className="inline">{deep.followers}</dd>
                            </div>
                          )}
                          {deep.posts_total && (
                            <div>
                              <dt className="inline font-medium">Publications : </dt>
                              <dd className="inline">{deep.posts_total}</dd>
                            </div>
                          )}
                          <div>
                            <dt className="inline font-medium">Fréquence : </dt>
                            <dd className="inline">
                              {deep.posts_per_week !== null
                                ? `${deep.posts_per_week} publication(s) / semaine`
                                : deep.posts_last_month || "Non estimée"}
                            </dd>
                          </div>
                          {deep.last_post && (
                            <div>
                              <dt className="inline font-medium">Dernier post : </dt>
                              <dd className="inline">{deep.last_post}</dd>
                            </div>
                          )}
                          <div>
                            <dt className="inline font-medium">Engagement : </dt>
                            <dd className="inline capitalize">{deep.engagement || "non évalué"}</dd>
                          </div>
                          {deep.engagement_notes && <div className="italic">{deep.engagement_notes}</div>}
                          {deep.issues.length > 0 && (
                            <ul className="list-inside list-disc text-red-600 dark:text-red-400">
                              {deep.issues.map((issue) => (
                                <li key={issue}>{issue}</li>
                              ))}
                            </ul>
                          )}
                          <button
                            onClick={() => analyzeSocial(network)}
                            disabled={deepLoading !== null}
                            className="mt-1 text-xs font-medium text-blue-600 hover:underline disabled:opacity-50 dark:text-blue-400"
                          >
                            {deepLoading === network ? "Analyse en cours..." : "Relancer l'analyse"}
                          </button>
                        </dl>
                      ) : hasProfile ? (
                        <button
                          onClick={() => analyzeSocial(network)}
                          disabled={deepLoading !== null}
                          className="rounded-lg border border-zinc-300 px-3 py-1.5 text-xs font-medium hover:bg-zinc-100 disabled:cursor-not-allowed disabled:opacity-50 dark:border-zinc-700 dark:hover:bg-zinc-800"
                        >
                          {deepLoading === network ? "Analyse en cours..." : `Analyser la page (≈5 crédits)`}
                        </button>
                      ) : (
                        <p className="text-xs text-zinc-400">Aucun profil {network} détecté</p>
                      )}
                    </div>
                  );
                })}
              </div>
              {deepError && (
                <p className="mt-3 rounded-md bg-red-100 px-3 py-2 text-xs text-red-700 dark:bg-red-950 dark:text-red-300">
                  {deepError}
                </p>
              )}
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <h3 className="mb-1 text-xs font-semibold uppercase tracking-wide text-zinc-500">Emails</h3>
                {selected.emails.length > 0 ? (
                  <ul className="space-y-1 text-sm">
                    {selected.emails.map((e) => {
                      const check = emailChecks[e];
                      return (
                        <li key={e}>
                          <a href={`mailto:${e}`} className="text-blue-600 hover:underline dark:text-blue-400">
                            {e}
                          </a>
                          {check && (
                            <span
                              className={`ml-2 rounded px-1.5 py-0.5 text-xs ${
                                check.status === "ok"
                                  ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300"
                                  : check.status === "warn"
                                    ? "bg-amber-100 text-amber-700 dark:bg-amber-950 dark:text-amber-300"
                                    : "bg-red-100 text-red-700 dark:bg-red-950 dark:text-red-300"
                              }`}
                              title={check.reason}
                            >
                              {check.status === "ok" ? "✓ valide" : check.status === "warn" ? "⚠ à vérifier" : "✗ invalide"}
                            </span>
                          )}
                        </li>
                      );
                    })}
                  </ul>
                ) : (
                  <p className="text-sm text-zinc-400">Aucun email trouvé</p>
                )}
                <h3 className="mb-1 mt-3 text-xs font-semibold uppercase tracking-wide text-zinc-500">Téléphones</h3>
                {selected.phones.length > 0 ? (
                  <ul className="text-sm">
                    {selected.phones.map((t) => (
                      <li key={t}>{t}</li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-sm text-zinc-400">Aucun téléphone trouvé</p>
                )}
                <h3 className="mb-1 mt-3 text-xs font-semibold uppercase tracking-wide text-zinc-500">Réseaux sociaux</h3>
                <div className="flex flex-wrap gap-2">
                  {(["linkedin", "instagram", "twitter", "facebook"] as const).map(
                    (network) =>
                      selected.socials[network] && (
                        <a
                          key={network}
                          href={selected.socials[network]}
                          target="_blank"
                          rel="noreferrer"
                          className="rounded-md bg-zinc-100 px-2 py-1 text-xs font-medium hover:bg-zinc-200 dark:bg-zinc-800 dark:hover:bg-zinc-700"
                        >
                          {network === "twitter" ? "X/Twitter" : network.charAt(0).toUpperCase() + network.slice(1)}
                        </a>
                      )
                  )}
                  {!selected.socials.linkedin &&
                    !selected.socials.instagram &&
                    !selected.socials.twitter &&
                    !selected.socials.facebook && <p className="text-sm text-zinc-400">Aucun</p>}
                </div>
              </div>
              <div>
                {selected.decision_maker && (
                  <>
                    <h3 className="mb-1 text-xs font-semibold uppercase tracking-wide text-zinc-500">Décideur</h3>
                    <p className="text-sm">
                      {selected.decision_maker}
                      {selected.decision_maker_role && (
                        <span className="text-zinc-500 dark:text-zinc-400"> — {selected.decision_maker_role}</span>
                      )}
                    </p>
                  </>
                )}
                {selected.services.length > 0 && (
                  <>
                    <h3 className="mb-1 mt-3 text-xs font-semibold uppercase tracking-wide text-zinc-500">Services</h3>
                    <div className="flex flex-wrap gap-1">
                      {selected.services.map((s) => (
                        <span
                          key={s}
                          className="rounded-md bg-zinc-100 px-2 py-0.5 text-xs dark:bg-zinc-800"
                        >
                          {s}
                        </span>
                      ))}
                    </div>
                  </>
                )}
                {selected.company_size && (
                  <>
                    <h3 className="mb-1 mt-3 text-xs font-semibold uppercase tracking-wide text-zinc-500">Taille</h3>
                    <p className="text-sm">{selected.company_size}</p>
                  </>
                )}
                {selected.signals.length > 0 && (
                  <>
                    <h3 className="mb-1 mt-3 text-xs font-semibold uppercase tracking-wide text-zinc-500">
                      Signaux d&apos;opportunité
                    </h3>
                    <ul className="list-inside list-disc text-sm text-zinc-600 dark:text-zinc-300">
                      {selected.signals.map((s) => (
                        <li key={s}>{s}</li>
                      ))}
                    </ul>
                  </>
                )}
              </div>
            </div>

            <button
              onClick={() => setSelected(null)}
              className="mt-6 w-full rounded-lg border border-zinc-300 py-2 text-sm font-medium hover:bg-zinc-100 dark:border-zinc-700 dark:hover:bg-zinc-800"
            >
              Fermer
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
