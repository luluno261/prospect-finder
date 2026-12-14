export interface Metier {
  id: string;
  label: string;
  emoji: string;
  description: string;
  queryTemplates: string[];
  auditFocus: string[];
}

export const METIERS: Metier[] = [
  {
    id: "plombier",
    label: "Plombier",
    emoji: "🔧",
    description: "Plombiers, chauffagistes, dépannage plomberie",
    queryTemplates: ["plombier {ville}", "artisan plombier chauffagiste {ville}", "dépannage plomberie urgence {ville}"],
    auditFocus: ["réservation / rappel automatique en ligne", "fiche d'urgence visible (téléphone en évidence)", "visibilité Google locale"],
  },
  {
    id: "electricien",
    label: "Électricien",
    emoji: "⚡",
    description: "Électriciens, entreprises d'électricité générale",
    queryTemplates: ["électricien {ville}", "entreprise électricité générale {ville}", "électricien artisan dépannage {ville}"],
    auditFocus: ["devis en ligne", "zone d'intervention claire", "avis clients mis en avant"],
  },
  {
    id: "menuisier",
    label: "Menuisier / Artisan bois",
    emoji: "🪚",
    description: "Menuisiers, ébénistes, agenceurs",
    queryTemplates: ["menuisier {ville}", "ébéniste artisan bois {ville}", "cuisine sur mesure artisan {ville}"],
    auditFocus: ["galerie de réalisations avec photos", "devis en ligne", "présentation des matériaux"],
  },
  {
    id: "restaurant",
    label: "Restaurant",
    emoji: "🍽️",
    description: "Restaurants, bistros, traiteurs",
    queryTemplates: ["restaurant {ville}", "bistrot cuisine maison {ville}", "traiteur événementiel {ville}"],
    auditFocus: ["réservation en ligne", "menu à jour et lisible sur mobile", "commande / click & collect"],
  },
  {
    id: "immobilier",
    label: "Immobilier",
    emoji: "🏠",
    description: "Agences immobilières, mandataires, chasseurs",
    queryTemplates: ["agence immobilière {ville}", "mandataire immobilier {ville}", "chasseur appartement {ville}"],
    auditFocus: ["recherche de biens performante", "photos de qualité", "estimation en ligne"],
  },
  {
    id: "garage",
    label: "Garage auto",
    emoji: "🚗",
    description: "Garages, carrosseries, centres auto",
    queryTemplates: ["garage automobile {ville}", "carrossier {ville}", "centre entretien voiture {ville}"],
    auditFocus: ["prise de rendez-vous en ligne", "tarifs transparents", "vehicules de remplacement"],
  },
  {
    id: "coiffure",
    label: "Coiffure / Beauté",
    emoji: "💇",
    description: "Salons de coiffure, instituts, barbiers",
    queryTemplates: ["salon coiffure {ville}", "institut beauté {ville}", "barbier barber shop {ville}"],
    auditFocus: ["réservation en ligne", "tarifs affichés", "galerie Instagram intégrée"],
  },
  {
    id: "dentiste",
    label: "Dentiste / Santé",
    emoji: "🦷",
    description: "Dentistes, kinés, ostéos, cabinets médicaux",
    queryTemplates: ["dentiste {ville}", "cabinet kinésithérapie {ville}", "ostéopathe {ville}"],
    auditFocus: ["prise de rendez-vous en ligne", "infos praticiens à jour", "accessibilité PMR indiquée"],
  },
  {
    id: "avocat",
    label: "Avocat / Juriste",
    emoji: "⚖️",
    description: "Cabinets d'avocats, juristes, notaires",
    queryTemplates: ["avocat {ville}", "cabinet avocats droit des affaires {ville}", "notaire {ville}"],
    auditFocus: ["présentation des domaines d'expertise", "prise de premier contact", "articles / veille juridique"],
  },
  {
    id: "commerce",
    label: "Commerce local",
    emoji: "🛍️",
    description: "Boutiques, fleuristes, cavistes, librairies...",
    queryTemplates: ["boutique {ville}", "fleuriste {ville}", "caviste épicerie fine {ville}"],
    auditFocus: ["boutique en ligne", "horaires et carte à jour", "click & collect"],
  },
  {
    id: "hotel",
    label: "Hôtel / Gîte",
    emoji: "🏨",
    description: "Hôtels, chambres d'hôtes, gîtes",
    queryTemplates: ["hôtel {ville}", "chambres d'hôtes {ville}", "gîte rural {ville}"],
    auditFocus: ["réservation directe (sans OTA)", "photos professionnelles", "multilingue"],
  },
  {
    id: "coach",
    label: "Coach / Consultant",
    emoji: "🎯",
    description: "Coachs, consultants, formateurs indépendants",
    queryTemplates: ["coach professionnel {ville}", "consultant formation {ville}", "cabinet conseil {ville}"],
    auditFocus: ["offre claire et tarifs", "témoignages clients", "calendrier de rendez-vous"],
  },
  {
    id: "paysagiste",
    label: "Paysagiste / Jardinier",
    emoji: "🌳",
    description: "Paysagistes, jardiniers, élagueurs",
    queryTemplates: ["paysagiste {ville}", "entretien jardin {ville}", "élagage abattage {ville}"],
    auditFocus: ["galerie avant/après", "devis en ligne", "zone d'intervention"],
  },
  {
    id: "ecommerce",
    label: "E-commerce",
    emoji: "📦",
    description: "Boutiques en ligne en pleine croissance",
    queryTemplates: ["boutique en ligne {ville}", "e-shop marque française {ville}", "vente en ligne artisanat {ville}"],
    auditFocus: ["tunnel de commande optimisé", "SEO produit", "emailing / newsletter"],
  },
];

export function getMetier(id: string): Metier | undefined {
  return METIERS.find((m) => m.id === id);
}

export function buildQueries(metier: Metier, city: string, count: number): string[] {
  const place = city.trim() || "France";
  return metier.queryTemplates.slice(0, count).map((t) => t.replace("{ville}", place));
}

export interface MetierSummary {
  id: string;
  label: string;
  emoji: string;
  description: string;
}
