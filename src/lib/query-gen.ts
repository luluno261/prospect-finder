const MISTRAL_API = "https://api.mistral.ai/v1/chat/completions";

export async function generateQueries(target: string, cities: string[]): Promise<string[] | null> {
  const key = process.env.MISTRAL_API_KEY;
  if (!key) return null;

  const place = cities.length > 0 ? cities.join(", ") : "France";
  const system =
    "Tu es un assistant de prospection. On te décrit un type d'entreprises à cibler et une zone géographique. " +
    "Génère 3 requêtes de recherche Google efficaces pour trouver les sites officiels (pas les annuaires) de ces " +
    "entreprises dans cette zone. Varie les formulations (termes métier, synonymes, formulations qu'utilisent les " +
    "entreprises elles-mêmes). Réponds uniquement en JSON : { \"queries\": [\"...\", \"...\", \"...\"] }.";

  try {
    const res = await fetch(MISTRAL_API, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${key}` },
      body: JSON.stringify({
        model: "mistral-small-latest",
        temperature: 0.4,
        response_format: { type: "json_object" },
        messages: [
          { role: "system", content: system },
          { role: "user", content: JSON.stringify({ cible: target, zone: place }) },
        ],
      }),
    });
    if (!res.ok) return null;
    const payload = await res.json();
    const content = payload?.choices?.[0]?.message?.content;
    if (typeof content !== "string") return null;
    const parsed = JSON.parse(content);
    const queries = Array.isArray(parsed.queries)
      ? parsed.queries.filter((q: unknown): q is string => typeof q === "string" && q.trim().length > 2)
      : [];
    return queries.length > 0 ? queries.slice(0, 3) : null;
  } catch {
    return null;
  }
}
