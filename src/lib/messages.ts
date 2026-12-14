import type { Prospect, ProspectMessages, ChannelMessage } from "./types";

const MISTRAL_API = "https://api.mistral.ai/v1/chat/completions";

const SYSTEM_PROMPT = `Tu es un expert en prospection commerciale pour des freelances et agences.
On te fournit les informations d'un prospect (dont les audits de son site web, de sa présence sur les réseaux
sociaux et de ses outils publicitaires) ainsi que l'offre du freelance. Génère une séquence de messages prêts à envoyer.

Règles impératives :
- Français naturel et direct, sans formules creuses ("je me permets", "en espérant que...", "je voulais savoir si...").
- Chaque message mentionne un élément concret et spécifique observé chez ce prospect.
- Court : email initial max 120 mots, relances max 60 mots, DM Instagram/LinkedIn max 500 caractères, script d'appel ~150 mots.
- L'email a un objet court (max 8 mots, sans point d'exclamation, sans mot "gratuit" ou "urgence").
- La relance apporte un angle NOUVEAU (un autre bénéfice, une question, une observation), elle ne dit pas "je me permets de remonter ma demande".
- Le script d'appel contient : accroche d'ouverture, 2 questions de découverte, réponses aux 2 objections les plus probables, et une proposition de rendez-vous.
- Ton adapté au canal : DM = conversationnel, LinkedIn = professionnel mais humain, appel = oral.

Réponds UNIQUEMENT en JSON avec exactement cette structure :
{
  "email": { "initial": { "subject": "...", "text": "..." }, "relance_j3": { "subject": "...", "text": "..." }, "relance_j7": { "subject": "...", "text": "..." } },
  "instagram": { "initial": { "text": "..." }, "relance_j3": { "text": "..." } },
  "linkedin": { "initial": { "text": "..." }, "relance_j3": { "text": "..." } },
  "phone": { "initial": { "text": "..." } }
}`;

function prospectContext(prospect: Prospect, offer: string): string {
  const deep = prospect.social_deep?.length
    ? prospect.social_deep.map(
        (d) =>
          `${d.network}: ${d.followers || "abonnés inconnus"}, ${d.posts_per_week !== null ? `${d.posts_per_week} publications/semaine` : "fréquence inconnue"}, engagement ${d.engagement || "non évalué"}`
      )
    : [];
  return JSON.stringify({
    offre_du_freelance: offer || "Non précisée : reste générique mais concret",
    prospect: {
      entreprise: prospect.company_name,
      dirigeant: prospect.decision_maker
        ? `${prospect.decision_maker}${prospect.decision_maker_role ? ` (${prospect.decision_maker_role})` : ""}`
        : null,
      description: prospect.description,
      services: prospect.services,
      emails_disponibles: prospect.emails.slice(0, 2),
      audit_site: { score: prospect.audit_score, problemes: prospect.audit_issues },
      audit_reseaux_sociaux: { score: prospect.social_score, problemes: prospect.social_issues },
      audit_publicite: { score: prospect.ads_score, problemes: prospect.ads_issues },
      analyse_sociale_approfondie: deep,
    },
  });
}

function parseMessage(value: unknown): ChannelMessage | null {
  if (typeof value === "string" && value.trim()) return { text: value.trim() };
  if (value && typeof value === "object") {
    const obj = value as Record<string, unknown>;
    const text = typeof obj.text === "string" ? obj.text.trim() : "";
    if (!text) return null;
    const subject = typeof obj.subject === "string" ? obj.subject.trim() : undefined;
    return subject ? { text, subject } : { text };
  }
  return null;
}

export async function generateMessages(
  prospect: Prospect,
  offer: string
): Promise<{ ok: true; messages: ProspectMessages } | { ok: false; error: string }> {
  const key = process.env.MISTRAL_API_KEY;
  if (!key) {
    return { ok: false, error: "MISTRAL_API_KEY manquante : ajoutez-la dans .env.local pour générer les messages." };
  }

  try {
    const res = await fetch(MISTRAL_API, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${key}` },
      body: JSON.stringify({
        model: "mistral-small-latest",
        temperature: 0.6,
        response_format: { type: "json_object" },
        messages: [
          { role: "system", content: SYSTEM_PROMPT },
          { role: "user", content: prospectContext(prospect, offer) },
        ],
      }),
    });
    if (!res.ok) {
      const text = await res.text().catch(() => "");
      return { ok: false, error: `Génération impossible (${res.status}) : ${text.slice(0, 200)}` };
    }
    const payload = await res.json();
    const content = payload?.choices?.[0]?.message?.content;
    if (typeof content !== "string") return { ok: false, error: "Réponse IA illisible." };
    const parsed = JSON.parse(content) as Record<string, Record<string, unknown>>;

    const email = parsed.email ?? {};
    const instagram = parsed.instagram ?? {};
    const linkedin = parsed.linkedin ?? {};
    const phone = parsed.phone ?? {};

    const initial = parseMessage(email.initial);
    const relanceJ3 = parseMessage(email.relance_j3);
    const relanceJ7 = parseMessage(email.relance_j7);
    const igInitial = parseMessage(instagram.initial);
    const igRelance = parseMessage(instagram.relance_j3);
    const liInitial = parseMessage(linkedin.initial);
    const liRelance = parseMessage(linkedin.relance_j3);
    const phoneInitial = parseMessage(phone.initial);

    if (!initial || !relanceJ3 || !relanceJ7 || !igInitial || !igRelance || !liInitial || !liRelance || !phoneInitial) {
      return { ok: false, error: "Réponse IA incomplète : régénérez les messages." };
    }

    return {
      ok: true,
      messages: {
        generated_at: new Date().toISOString(),
        offer_used: offer,
        email: { initial, relance_j3: relanceJ3, relance_j7: relanceJ7 },
        instagram: { initial: igInitial, relance_j3: igRelance },
        linkedin: { initial: liInitial, relance_j3: liRelance },
        phone: { initial: phoneInitial },
      },
    };
  } catch (error) {
    return {
      ok: false,
      error: `Erreur lors de la génération : ${error instanceof Error ? error.message : "inconnue"}`,
    };
  }
}
