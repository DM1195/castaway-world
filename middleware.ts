import { NextResponse, type NextRequest } from "next/server";
import { MIN_PASSCODE, NO_DATABASE, SESSION_COOKIE, isDemo, noDatabase, sessionOk } from "./app/_lib/auth";

export async function middleware(req: NextRequest) {
  if (noDatabase(process.env)) return new NextResponse(NO_DATABASE, { status: 503, headers: { "content-type": "text/plain; charset=utf-8" } });
  const { pathname, search } = req.nextUrl;
  if (isDemo() || pathname === "/login" || pathname.startsWith("/api/")) return NextResponse.next();
  const passcode = process.env.OWNER_PASSCODE;
  const url = req.nextUrl.clone();
  url.pathname = "/login";
  url.search = "";
  if (!passcode) {
    url.searchParams.set("error", "unset");
    return NextResponse.redirect(url);
  }
  if (passcode.length < MIN_PASSCODE) {
    url.searchParams.set("error", "short");
    return NextResponse.redirect(url);
  }
  if (await sessionOk(req.cookies.get(SESSION_COOKIE)?.value, passcode, false)) return NextResponse.next();
  url.searchParams.set("next", pathname + search);
  return NextResponse.redirect(url);
}

export const config = { matcher: ["/((?!_next/static|_next/image|favicon.ico|icon.svg|apple-icon|manifest.webmanifest).*)"] };
