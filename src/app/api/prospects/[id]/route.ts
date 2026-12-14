import { NextResponse } from "next/server";
import { deleteProspect, updateProspect } from "@/lib/store";
import type { ProspectStatus } from "@/lib/types";

interface RouteContext {
  params: Promise<{ id: string }>;
}

export async function PATCH(request: Request, context: RouteContext) {
  const { id } = await context.params;
  let body: { status?: ProspectStatus; notes?: string; last_contact_at?: string };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Corps de requête invalide." }, { status: 400 });
  }

  const patch: { status?: ProspectStatus; notes?: string; last_contact_at?: string } = {};
  if (body.status !== undefined) patch.status = body.status;
  if (body.notes !== undefined) patch.notes = body.notes;
  if (body.last_contact_at !== undefined) patch.last_contact_at = body.last_contact_at;
  if (Object.keys(patch).length === 0) {
    return NextResponse.json({ error: "Aucune modification fournie." }, { status: 400 });
  }

  const updated = await updateProspect(id, patch);
  if (!updated) {
    return NextResponse.json({ error: "Prospect introuvable ou statut invalide." }, { status: 404 });
  }
  return NextResponse.json({ prospect: updated });
}

export async function DELETE(_request: Request, context: RouteContext) {
  const { id } = await context.params;
  const deleted = await deleteProspect(id);
  if (!deleted) {
    return NextResponse.json({ error: "Prospect introuvable." }, { status: 404 });
  }
  return NextResponse.json({ ok: true });
}
