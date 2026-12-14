import { NextResponse } from "next/server";
import { listProspects, updateProspect } from "@/lib/store";
import { generateMessages } from "@/lib/messages";

export const maxDuration = 120;

export async function POST(request: Request) {
  let body: { prospect_id?: string; offer?: string };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Corps de requête invalide." }, { status: 400 });
  }

  const prospects = await listProspects();
  const prospect = prospects.find((p) => p.id === body.prospect_id);
  if (!prospect) {
    return NextResponse.json({ error: "Prospect introuvable." }, { status: 404 });
  }

  const result = await generateMessages(prospect, body.offer ?? prospect.messages?.offer_used ?? "");
  if (!result.ok) {
    return NextResponse.json({ error: result.error }, { status: 502 });
  }

  const updated = await updateProspect(prospect.id, { messages: result.messages });
  if (!updated) {
    return NextResponse.json({ error: "Prospect introuvable." }, { status: 404 });
  }
  return NextResponse.json({ prospect: updated });
}
