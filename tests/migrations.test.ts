import { readFileSync } from "node:fs";
import path from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { expect, test } from "vitest";

const dir = path.join(process.cwd(), "drizzle");
const journal = JSON.parse(readFileSync(path.join(dir, "meta/_journal.json"), "utf8")) as { entries: { idx: number; tag: string }[] };
const parts = (idx: number) => {
  const entry = journal.entries.find((e) => e.idx === idx);
  if (!entry) throw new Error(`no migration ${idx}`);
  return readFileSync(path.join(dir, `${entry.tag}.sql`), "utf8").split("--> statement-breakpoint").map((p) => p.trim()).filter(Boolean);
};

test("migration 0017 refuses a world that has not carried", async () => {
  const pg = new PGlite();
  for (let idx = 0; idx <= 16; idx++) for (const part of parts(idx)) await pg.exec(part);
  await pg.exec(`INSERT INTO "owner_settings" DEFAULT VALUES`);
  const drop = parts(17);
  await expect(pg.exec(drop[0])).rejects.toThrow(/has not carried/);
  await pg.query("SELECT carried_at, stars_from FROM owner_settings");
  await pg.exec("UPDATE owner_settings SET carried_at = now()");
  for (const part of drop) await pg.exec(part);
  const cols = await pg.query<{ column_name: string }>("SELECT column_name FROM information_schema.columns WHERE table_name = 'owner_settings'");
  const names = cols.rows.map((r) => r.column_name);
  expect(names).not.toContain("carried_at");
  expect(names).not.toContain("stars_from");
  await pg.close();
});
