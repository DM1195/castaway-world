import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { describe, expect, test } from "vitest";
import { rewrite } from "../scripts/licenses.mts";

describe("open source", () => {
  test("the README's deploy button asks for OWNER_PASSCODE and adds Neon", () => {
    const link = readFileSync("README.md", "utf8").match(/\((https:\/\/vercel\.com\/new\/clone\?[^)]+)\)/)?.[1] ?? "";
    const q = new URL(link).searchParams;
    expect(q.get("repository-url")).toBe("https://github.com/DM1195/castaway-world");
    expect(q.get("project-name")).toBe("castaway-world");
    expect(q.get("repository-name")).toBe("castaway-world");
    expect(q.get("envLink")).toBe("https://github.com/DM1195/castaway-world#deploy-your-own");
    expect(q.get("env")).toBe("OWNER_PASSCODE");
    expect(JSON.parse(q.get("stores") ?? "null")).toEqual([{ type: "integration", integrationSlug: "neon", productSlug: "neon", protocol: "storage" }]);
  });

  test("THIRD-PARTY-LICENSES.md lists every package in package-lock.json", () => {
    const file = readFileSync("THIRD-PARTY-LICENSES.md", "utf8");
    const lock = JSON.parse(readFileSync("package-lock.json", "utf8"));
    expect(rewrite(file, lock)).toBe(file);
  });

  test("no home paths, emails or build history outside the build docs", () => {
    const names = execFileSync("git", ["ls-files", "-z", "--cached", "--others", "--exclude-standard"], { encoding: "utf8", maxBuffer: 64 * 1024 * 1024 })
      .split("\0")
      .filter((f) => f && existsSync(f));
    const skip = (f: string) => f.startsWith("docs/phases/") || f.startsWith("private/") || f.startsWith("docs/design/") || f === "CLAUDE.md" || f === "tests/open-source.test.ts" || /\.(png|jpg|glb|webm|ico)$/.test(f);
    const home = /\/Users\/|@gmail\.com/;
    const email = /[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(\.[A-Za-z0-9-]+)*\.[A-Za-z]{2,}/;
    const history = /docs\/phases|\bPrompt \d/;
    const hits: string[] = [];
    for (const f of names.filter((x) => !skip(x))) {
      const text = readFileSync(f, "utf8");
      if (home.test(text)) hits.push(`${f}: home`);
      if (f !== "package-lock.json" && email.test(text)) hits.push(`${f}: email`); // npm copies package authors' addresses
      if (!f.startsWith("drizzle/") && history.test(text)) hits.push(`${f}: build history`);
    }
    expect(hits).toEqual([]);
  });

  test("checks run on GitHub for every pull request", () => {
    const workflow = readFileSync(".github/workflows/check.yml", "utf8");
    for (const part of ["pull_request:", "npm run lint", "npm test", "npm run build", "gitleaks/gitleaks-action", "npm run e2e"]) expect(workflow).toContain(part);
    for (const f of ["SECURITY.md", "CODE_OF_CONDUCT.md", "CHANGELOG.md", ".nvmrc"]) expect(existsSync(f), f).toBe(true);
    expect(readFileSync(".nvmrc", "utf8")).toBe("24\n");
  });
});
