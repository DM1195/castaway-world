export const SESSION_COOKIE = "sw_owner";
export const SESSION_MAX_AGE_SECONDS = 60 * 60 * 24 * 30;
export const MIN_PASSCODE = 12;
export const DEMO_REFUSED = "Not in the demo. Deleting, settings and API keys work in your own world.";

export function isDemo(): boolean {
  return process.env.DEMO_MODE === "1";
}

export const NO_DATABASE = "No database: connect a Neon database to this Vercel project (Storage tab, then Connect Project), which sets DATABASE_URL, then redeploy.";

// Vercel's disk is read-only and wiped on every deploy, so a world there needs Postgres.
export function noDatabase(env: Record<string, string | undefined>): boolean {
  return Boolean(env.VERCEL) && env.DEMO_MODE !== "1" && !env.DATABASE_URL;
}

const utf8 = (text: string) => new TextEncoder().encode(text);
const hex = (bytes: ArrayBuffer) => Array.from(new Uint8Array(bytes), (b) => b.toString(16).padStart(2, "0")).join("");

// The cookie is signed with a key stretched from the passcode (310,000 PBKDF2 rounds), so a stolen cookie
// cannot be checked against guesses quickly, and changing the passcode signs everyone out.
const keys = new Map<string, Promise<CryptoKey>>();
function sessionKey(passcode: string): Promise<CryptoKey> {
  if (keys.size > 4) keys.clear();
  let key = keys.get(passcode);
  if (!key) {
    key = crypto.subtle
      .importKey("raw", utf8(passcode), "PBKDF2", false, ["deriveKey"])
      .then((base) =>
        crypto.subtle.deriveKey(
          { name: "PBKDF2", salt: utf8("castaway-world session v1"), iterations: 310_000, hash: "SHA-256" },
          base,
          { name: "HMAC", hash: "SHA-256", length: 256 },
          false,
          ["sign"],
        ),
      );
    keys.set(passcode, key);
  }
  return key;
}

// "v1.<expires, ms since 1970>.<HMAC-SHA256 of "v1.<expires>" as 64 hex characters>"
export async function makeSession(passcode: string, now = Date.now()): Promise<string> {
  const exp = now + SESSION_MAX_AGE_SECONDS * 1000;
  return `v1.${exp}.${hex(await crypto.subtle.sign("HMAC", await sessionKey(passcode), utf8(`v1.${exp}`)))}`;
}

// True when the cookie is signed with the passcode and not expired. Demo mode has no passcode. Web Crypto only:
// middleware runs on the edge.
export async function sessionOk(cookie: string | undefined, passcode: string | undefined, demo: boolean, now = Date.now()): Promise<boolean> {
  if (demo) return true;
  if (!passcode || !cookie || passcode.length < MIN_PASSCODE) return false;
  const parts = cookie.split(".");
  if (parts.length !== 3 || parts[0] !== "v1" || !/^\d+$/.test(parts[1])) return false;
  const exp = Number(parts[1]);
  if (exp <= now || exp > now + SESSION_MAX_AGE_SECONDS * 1000 + 60_000) return false;
  const want = hex(await crypto.subtle.sign("HMAC", await sessionKey(passcode), utf8(`v1.${parts[1]}`)));
  const got = parts[2];
  if (want.length !== got.length) return false;
  let diff = 0;
  for (let i = 0; i < want.length; i++) diff |= want.charCodeAt(i) ^ got.charCodeAt(i);
  return diff === 0;
}

export function safeNext(next: string | null | undefined): string {
  if (!next || !next.startsWith("/") || next.startsWith("//") || next.startsWith("/\\") || next.startsWith("/login")) return "/";
  return next;
}
