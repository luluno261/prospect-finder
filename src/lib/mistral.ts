import type { ContactData } from "./firecrawl";

export interface Qualification {
  score: number;
  pitch: string;
}

export async function qualifyProspect(
  contact: ContactData,
  website: string,
  offer: string
): Promise<Qualification | null> {
  const key = process.env.MISTRAL_API_KEY;
  if (!key) return null;

  const system =
    "Tu es un assistant de prospection commerciale pour des freelances et agences à la recherche de clients. " +
    "On te fournit les informations collectées sur une entreprise et l'offre du freelance qui la contacte. " +
    "Réponds uniquement en JSON avec les clés \"score\" (entier 0-100: probabilité que cette entreprise ait besoin de l'offre, " +
    "en tenant compte des signaux d'achat, de l'état du site web, de la présence sur les réseaux sociaux et des " +
    "outils publicitaires détectés (un site mal conçu, une absence de réseaux sociaux actifs ou de pixels de " +
    "remarketing sont des opportunités pour un freelance web, community manager ou traffic manager, mais peuvent " +
    "être des freins pour d'autres offres), de la présence de contacts directs et de la cohérence " +
    "entre l'offre et l'activité) " +
    "et \"pitch\" (message d'approche personnalisé en français, 2-3 phrases, ton direct et humain, sans formules creuses, " +
    "qui mentionne un élément concret observé chez le prospect (dont un problème de son site si pertinent) et ce que " +
    "l'offre lui apporte).";

  const user = JSON.stringify({
    offre_du_freelance: offer || "Non précisée",
    site_web: website,
    audit_du_site: {
      score_qualite: contact.audit.score,
      problemes_detectes: contact.audit.issues,
    },
    presence_reseaux_sociaux: {
      score: contact.social_audit.score,
      problemes: contact.social_audit.issues,
    },
    publicite_tracking: contact.ads_audit
      ? { pixels_detectes: contact.ads_audit.pixels, problemes: contact.ads_audit.issues }
      : null,
    entreprise: {
      nom: contact.company_name,
      description: contact.description,
      services: contact.services,
      taille: contact.company_size,
      signaux: contact.buying_signals,
      email_contact: (contact.emails ?? []).slice(0, 2),
      dirigeant: contact.decision_maker_name
        ? `${contact.decision_maker_name} (${contact.decision_maker_role})`
        : null,
    },
  });

  try {
    const res = await fetch("https://api.mistral.ai/v1/chat/completions", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${key}`,
      },
      body: JSON.stringify({
        model: "mistral-small-latest",
        temperature: 0.3,
        response_format: { type: "json_object" },
        messages: [
          { role: "system", content: system },
          { role: "user", content: user },
        ],
      }),
    });
    if (!res.ok) return null;
    const payload = await res.json();
    const content = payload?.choices?.[0]?.message?.content;
    if (typeof content !== "string") return null;
    const parsed = JSON.parse(content);
    const score = Number(parsed.score);
    const pitch = typeof parsed.pitch === "string" ? parsed.pitch : "";
    if (!Number.isFinite(score) || !pitch) return null;
    return { score: Math.max(0, Math.min(100, Math.round(score))), pitch };
  } catch {
    return null;
  }
}
