// Imports events from a CSV file.
//   node adapters/csv/import.mts <file.csv> [--dry-run]
// Columns: id, type, project, occurredAt, source, value (optional), then any meta.<name> columns. A row without
// an id gets one made from its contents, so importing the same file twice stores nothing new.
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { postEvents, target, type Event } from "../_lib/post.mts";

// RFC 4180: commas, quoted fields, "" inside quotes, CRLF or LF. Blank lines are skipped.
export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c === '"' && text[i + 1] === '"') {
        field += '"';
        i++;
      } else if (c === '"') quoted = false;
      else field += c;
    } else if (c === '"') quoted = true;
    else if (c === ",") {
      row.push(field);
      field = "";
    } else if (c === "\n" || c === "\r") {
      if (c === "\r" && text[i + 1] === "\n") i++;
      row.push(field);
      if (row.some((f) => f !== "")) rows.push(row);
      row = [];
      field = "";
    } else field += c;
  }
  row.push(field);
  if (row.some((f) => f !== "")) rows.push(row);
  return rows;
}

const NUMBER = /^-?\d+(\.\d+)?$/;

export function toEvents(rows: string[][]): Event[] {
  const [head, ...body] = rows;
  if (!head) return [];
  const col = (name: string) => head.indexOf(name);
  for (const need of ["type", "project", "occurredAt", "source"]) if (col(need) < 0) throw new Error(`The CSV needs a "${need}" column.`);
  return body.map((r) => {
    const meta: Record<string, unknown> = {};
    head.forEach((h, i) => {
      if (h.startsWith("meta.") && r[i] !== undefined && r[i] !== "") meta[h.slice(5)] = NUMBER.test(r[i]) ? Number(r[i]) : r[i];
    });
    const e: Event = { id: r[col("id")] || `csv-${createHash("sha1").update(r.join("\u0000")).digest("hex").slice(0, 20)}`, type: r[col("type")], project: r[col("project")], occurredAt: r[col("occurredAt")], source: r[col("source")] };
    const v = col("value") >= 0 ? r[col("value")] : "";
    if (v !== "" && v !== undefined) e.value = Number(v);
    if (Object.keys(meta).length > 0) e.meta = meta;
    return e;
  });
}

async function main(args: string[]): Promise<void> {
  const file = args.find((a) => !a.startsWith("--"));
  if (!file) throw new Error("Use: node adapters/csv/import.mts <file.csv> [--dry-run]");
  const events = toEvents(parseCsv(readFileSync(file, "utf8")));
  if (args.includes("--dry-run")) {
    console.log(`${events.length} events read. Nothing sent.`);
    for (const e of events.slice(0, 3)) console.log(JSON.stringify(e));
    return;
  }
  const posted = await postEvents(target(), events);
  console.log(`${events.length} events: ${posted.stored} stored, ${posted.duplicate} already there.`);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  main(process.argv.slice(2)).catch((e: unknown) => {
    console.error(e instanceof Error ? e.message : String(e));
    process.exitCode = 1;
  });
}
