import { listProspects } from "@/lib/store";
import { STATUS_LABELS } from "@/lib/types";

function csvCell(value: unknown): string {
  const str = String(value ?? "");
  if (/[",;\n]/.test(str)) return `"${str.replace(/"/g, '""')}"`;
  return str;
}

export async function GET() {
  const prospects = await listProspects();
  const header = [
    "Entreprise",
    "Site web",
    "Emails",
    "Téléphones",
    "Décideur",
    "Fonction",
    "LinkedIn",
    "Instagram",
    "X/Twitter",
    "Facebook",
    "Services",
    "Taille",
    "Signaux",
    "Score",
    "Accroche",
    "Score site web",
    "Problèmes site web",
    "Score réseaux sociaux",
    "Problèmes réseaux sociaux",
    "Pixels publicitaires",
    "Problèmes publicité",
    "Dernier contact",
    "Statut",
    "Notes",
    "Ajouté le",
  ];
  const rows = prospects.map((p) =>
    [
      p.company_name,
      p.website,
      p.emails.join(" ; "),
      p.phones.join(" ; "),
      p.decision_maker,
      p.decision_maker_role,
      p.socials.linkedin,
      p.socials.instagram,
      p.socials.twitter,
      p.socials.facebook,
      p.services.join(" ; "),
      p.company_size,
      p.signals.join(" ; "),
      p.score ?? "",
      p.pitch ?? "",
      p.audit_score ?? "",
      p.audit_issues.join(" ; "),
      p.social_score ?? "",
      p.social_issues.join(" ; "),
      p.ads_pixels.join(" ; "),
      p.ads_issues.join(" ; "),
      p.last_contact_at ? p.last_contact_at.slice(0, 10) : "",
      STATUS_LABELS[p.status],
      p.notes,
      p.created_at,
    ]
      .map(csvCell)
      .join(";")
  );
  const csv = `\uFEFF${[header.map(csvCell).join(";"), ...rows].join("\n")}`;
  const filename = `prospects-${new Date().toISOString().slice(0, 10)}.csv`;
  return new Response(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${filename}"`,
    },
  });
}
