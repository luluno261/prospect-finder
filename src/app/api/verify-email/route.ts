import { NextResponse } from "next/server";
import { promises as dns } from "dns";
import type { EmailVerification } from "@/lib/types";

const DISPOSABLE_DOMAINS = new Set([
  "mailinator.com",
  "yopmail.com",
  "tempmail.com",
  "10minutemail.com",
  "guerrillamail.com",
  "trashmail.com",
  "jetable.org",
]);

const TYPO_DOMAINS: Record<string, string> = {
  "gnail.com": "gmail.com",
  "gmai.com": "gmail.com",
  "gmial.com": "gmail.com",
  "gmail.co": "gmail.com",
  "hotmial.com": "hotmail.com",
  "hotmai.com": "hotmail.com",
  "outlok.com": "outlook.com",
  "yahooo.com": "yahoo.com",
  "orang.fr": "orange.fr",
  "wanado.fr": "wanadoo.fr",
};

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const email = (searchParams.get("email") ?? "").trim().toLowerCase();

  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) {
    const result: EmailVerification = { email, status: "invalid", reason: "Adresse mal formée" };
    return NextResponse.json(result);
  }

  const domain = email.split("@")[1];

  if (DISPOSABLE_DOMAINS.has(domain)) {
    const result: EmailVerification = { email, status: "warn", reason: "Domaine jetable (email temporaire)" };
    return NextResponse.json(result);
  }

  const typo = TYPO_DOMAINS[domain];
  if (typo) {
    const result: EmailVerification = {
      email,
      status: "warn",
      reason: `Domaine probablement mal orthographié (${typo} ?)`,
    };
    return NextResponse.json(result);
  }

  try {
    const mx = await dns.resolveMx(domain);
    if (mx.length === 0) {
      const result: EmailVerification = {
        email,
        status: "invalid",
        reason: "Domaine sans serveur de réception (MX)",
      };
      return NextResponse.json(result);
    }
    const result: EmailVerification = {
      email,
      status: "ok",
      reason: `Domaine de réception valide (${mx[0].exchange})`,
    };
    return NextResponse.json(result);
  } catch {
    const result: EmailVerification = {
      email,
      status: "invalid",
      reason: "Domaine inexistant ou sans serveur de réception (MX)",
    };
    return NextResponse.json(result);
  }
}
