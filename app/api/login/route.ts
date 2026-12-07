import { NextResponse } from "next/server";
import { sameSecret } from "../../_lib/api-key";
import { MIN_PASSCODE, SESSION_COOKIE, SESSION_MAX_AGE_SECONDS, isDemo, makeSession, safeNext } from "../../_lib/auth";
import { clientOf, hit } from "../../_lib/rate-limit";

export async function POST(req: Request) {
  const form = await req.formData();
  const input = String(form.get("passcode") ?? "");
  const next = safeNext(String(form.get("next") ?? ""));
  const passcode = process.env.OWNER_PASSCODE;
  if (isDemo()) return NextResponse.redirect(new URL("/", req.url), 303);
  if (!passcode) return NextResponse.redirect(new URL("/login?error=unset", req.url), 303);
  if (passcode.length < MIN_PASSCODE) return NextResponse.redirect(new URL("/login?error=short", req.url), 303);
  if (hit("login", clientOf(req)) !== null) return NextResponse.redirect(new URL(`/login?error=wait&next=${encodeURIComponent(next)}`, req.url), 303);
  if (!sameSecret(input, passcode)) {
    return NextResponse.redirect(new URL(`/login?error=wrong&next=${encodeURIComponent(next)}`, req.url), 303);
  }
  const res = NextResponse.redirect(new URL(next, req.url), 303);
  // On https the cookie is partitioned: it also works when the world is shown in a frame on another site (setting
  // EMBED_ORIGINS), where browsers, Safari included, keep a separate copy for that site alone.
  const https = new URL(req.url).protocol === "https:" || process.env.NODE_ENV === "production";
  res.cookies.set(SESSION_COOKIE, await makeSession(passcode), {
    httpOnly: true,
    sameSite: https ? "none" : "lax",
    secure: https,
    partitioned: https,
    path: "/",
    maxAge: SESSION_MAX_AGE_SECONDS,
  });
  return res;
}
