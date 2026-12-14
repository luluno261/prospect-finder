import { NextResponse } from "next/server";
import { listProspects } from "@/lib/store";

export async function GET() {
  const prospects = await listProspects();
  return NextResponse.json({ prospects });
}
