import { readdirSync, readFileSync } from "node:fs";
import { NextRequest } from "next/server";
import { beforeAll, describe, expect, test } from "vitest";
import { DEMO_REFUSED, NO_DATABASE, makeSession, noDatabase, sessionOk } from "../app/_lib/auth";
import { deleteWorldAction, newKeyAction } from "../app/_world/actions";
import { POST as postEvent } from "../app/api/events/route";
import { POST as postLogin } from "../app/api/login/route";
import { LIMITS, clientOf, hit } from "../app/_lib/rate-limit";
import { dbTargetFromEnv } from "../engine/db";
import { middleware } from "../middleware";
import nextConfig, { frameAncestors } from "../next.config";

// Sets process.env keys for one test and puts the old values back afterwards.
async function withEnv(values: Record<string, string | undefined>, run: () => Promise<void>): Promise<void> {
  const old: Record<string, string | undefined> = {};
  for (const k of Object.keys(values)) {
    old[k] = process.env[k];
    if (values[k] === undefined) delete process.env[k];
    else process.env[k] = values[k];
  }
  try {
    await run();
  } finally {
    for (const k of Object.keys(old)) {
      if (old[k] === undefined) delete process.env[k];
      else process.env[k] = old[k];
    }
  }
}

beforeAll(() => {
  process.env.DEMO_MODE = "1";
});

describe("security", () => {
  test("a window allows max requests per client, then refuses until it ends", () => {
    const t = 1_000_000;
    for (let i = 0; i < LIMITS.batch.max; i++) expect(hit("batch", "1.2.3.4", t)).toBeNull();
    expect(hit("batch", "1.2.3.4", t + 1000)).toBe(59);
    expect(hit("batch", "5.6.7.8", t + 1000)).toBeNull();
    expect(hit("batch", "1.2.3.4", t + 60_000)).toBeNull();
  });

  test("the client is the address the nearest proxy saw", () => {
    expect(clientOf(new Request("http://w.test", { headers: { "x-forwarded-for": "9.9.9.9, 10.0.0.1" } }))).toBe("10.0.0.1");
    expect(clientOf(new Request("http://w.test", { headers: { "x-forwarded-for": "9.9.9.9, 10.0.0.1", "x-real-ip": "5.5.5.5" } }))).toBe("5.5.5.5");
    expect(clientOf(new Request("http://w.test"))).toBe("local");
  });

  test("ingest answers 429 with Retry-After past the limit, before checking the key", async () => {
    const send = () => postEvent(new Request("http://w.test/api/events", { method: "POST", headers: { "x-forwarded-for": "7.7.7.7", "content-type": "application/json" }, body: "{}" }));
    for (let i = 0; i < LIMITS.event.max; i++) expect((await send()).status).toBe(401);
    const res = await send();
    expect(res.status).toBe(429);
    expect(Number(res.headers.get("retry-after"))).toBeGreaterThan(0);
  });

  test("passcode guessing is slowed down", async () => {
    await withEnv({ DEMO_MODE: "", OWNER_PASSCODE: "right-passcode-1" }, async () => {
      const send = (passcode: string) => postLogin(new Request("http://w.test/api/login", { method: "POST", headers: { "x-forwarded-for": "8.8.8.8" }, body: new URLSearchParams({ passcode }) }));
      for (let i = 0; i < LIMITS.login.max; i++) expect((await send("guess")).headers.get("location")).toContain("error=wrong");
      expect((await send("right-passcode-1")).headers.get("location")).toContain("error=wait");
    });
  });

  test("without a database on Vercel every path answers 503 with the Neon message", async () => {
    await withEnv({ VERCEL: "1", DATABASE_URL: undefined, DEMO_MODE: "" }, async () => {
      for (const url of ["https://w.test/stats", "https://w.test/api/health"]) {
        const res = await middleware(new NextRequest(url));
        expect(res.status).toBe(503);
        expect(await res.text()).toBe(NO_DATABASE);
      }
    });
    expect(noDatabase({ VERCEL: "1", DATABASE_URL: "postgres://u:p@h/db" })).toBe(false);
    expect(noDatabase({ VERCEL: "1", DEMO_MODE: "1" })).toBe(false);
    expect(noDatabase({})).toBe(false);
  });

  test("Neon's pooled URL serves queries and the direct URL runs migrations", () => {
    expect(dbTargetFromEnv({ DATABASE_URL: "postgres://u:p@pool/db", DATABASE_URL_UNPOOLED: "postgres://u:p@direct/db" })).toEqual({ kind: "postgres", url: "postgres://u:p@pool/db", migrateUrl: "postgres://u:p@direct/db" });
    expect(dbTargetFromEnv({ DATABASE_URL: "postgres://u:p@pool/db" })).toEqual({ kind: "postgres", url: "postgres://u:p@pool/db", migrateUrl: "postgres://u:p@pool/db" });
  });

  test("a session cookie counts only when it is signed with the passcode and not expired", async () => {
    const PASS = "long-passcode-1";
    const t = 1_800_000_000_000;
    const cookie = await makeSession(PASS, t);
    expect(await sessionOk(cookie, PASS, false, t)).toBe(true);
    expect(await sessionOk(cookie, PASS, false, t + 31 * 24 * 60 * 60 * 1000)).toBe(false);
    const flipped = cookie.slice(0, -1) + (cookie.endsWith("0") ? "1" : "0");
    expect(await sessionOk(flipped, PASS, false, t)).toBe(false);
    expect(await sessionOk(cookie, "long-passcode-2", false, t)).toBe(false);
    expect(await sessionOk("a".repeat(64), PASS, false, t)).toBe(false);
    expect(await sessionOk(undefined, PASS, false, t)).toBe(false);
    expect(await sessionOk(cookie, undefined, false, t)).toBe(false);
    expect(await sessionOk(undefined, undefined, true)).toBe(true);
  });

  test("a passcode under 12 characters is refused", async () => {
    await withEnv({ OWNER_PASSCODE: "short-pass", DEMO_MODE: "" }, async () => {
      const res = await postLogin(new Request("http://w.test/api/login", { method: "POST", headers: { "x-forwarded-for": "6.6.6.6" }, body: new URLSearchParams({ passcode: "short-pass" }) }));
      expect(res.headers.get("location")).toContain("error=short");
      expect((await middleware(new NextRequest("http://w.test/stats"))).headers.get("location")).toContain("error=short");
    });
  });

  test("every page, route and server action checks the owner or the API key", () => {
    const files = (readdirSync("app", { recursive: true }) as string[]).map((f) => `app/${f}`);
    const text = (f: string) => readFileSync(f, "utf8");
    for (const f of files.filter((x) => x.endsWith("/page.tsx") && x !== "app/login/page.tsx")) expect(text(f), f).toContain("requireOwner(");
    for (const f of files.filter((x) => x.endsWith("/route.ts") && !x.startsWith("app/api/"))) expect(text(f), f).toContain("isOwner(");
    for (const f of files.filter((x) => x.endsWith("/route.ts") && x.startsWith("app/api/") && !x.startsWith("app/api/health/") && !x.startsWith("app/api/login/") && !x.startsWith("app/api/github/"))) expect(text(f), f).toContain("authorized(req)");
    expect(text("app/api/github/route.ts")).toContain("verifyGithub(");
    for (const f of files.filter((x) => /\.tsx?$/.test(x) && text(x).startsWith('"use server";'))) {
      const src = text(f);
      expect(src, f).toMatch(/async function attempt[\s\S]*?isOwner\(\)/);
      for (const chunk of src.split("\nexport async function ").slice(1)) expect(/attempt\(|done\(|isOwner\(/.test(chunk), chunk.slice(0, 60)).toBe(true);
    }
    expect(text("app/(world)/layout.tsx")).toContain("requireOwner(");
  });

  test("security headers are set on every path", async () => {
    expect(await nextConfig.headers!()).toEqual([
      {
        source: "/:path*",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "same-origin" },
          { key: "Content-Security-Policy", value: "frame-ancestors 'self'" },
          { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
        ],
      },
    ]);
    expect(nextConfig.poweredByHeader).toBe(false);
    expect(frameAncestors("https://dash.example.com http://127.0.0.1:3002 'unsafe-inline' https://x.test;script-src")).toBe("frame-ancestors 'self' https://dash.example.com http://127.0.0.1:3002");
  });

  test("on https the session cookie is partitioned, so it works inside a frame", async () => {
    await withEnv({ OWNER_PASSCODE: "pass-1234-5678", DEMO_MODE: undefined }, async () => {
      const res = await postLogin(new Request("https://w.test/api/login", { method: "POST", headers: { "x-forwarded-for": "9.9.9.9" }, body: new URLSearchParams({ passcode: "pass-1234-5678", next: "/" }) }));
      const cookie = res.headers.get("set-cookie") ?? "";
      for (const part of [/HttpOnly/i, /Secure/i, /SameSite=none/i, /Partitioned/i]) expect(cookie).toMatch(part);
    });
  });

  test("the demo refuses the actions that would wreck it", async () => {
    await withEnv({ DEMO_MODE: "1" }, async () => {
      expect(await deleteWorldAction("delete my world")).toEqual({ ok: false, error: DEMO_REFUSED });
      expect(await newKeyAction()).toEqual({ ok: false, error: DEMO_REFUSED });
    });
    const src = readFileSync("app/_world/actions.ts", "utf8");
    const chunks = src.split("\nexport async function ");
    for (const name of ["saveBasicsAction", "addProjectAction", "renameProjectAction", "archiveProjectAction", "setTypeSizeAction", "newKeyAction", "finishSetupAction", "deleteWorldAction", "describeProjectAction", "setPuzzleOnAction"]) {
      const chunk = chunks.find((c) => c.startsWith(`${name}(`));
      expect(chunk, name).toContain("owned(");
    }
  });
});
