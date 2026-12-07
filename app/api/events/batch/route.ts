import { getDb } from "../../../../engine/db";
import { batchSchema, ingest } from "../../../../engine/events";
import { authorized } from "../../../_lib/api-key";
import { builtinIssues, issuesOf, readJson } from "../../../_lib/events-api";
import { clientOf, hit, tooMany } from "../../../_lib/rate-limit";

export const dynamic = "force-dynamic";

// All or nothing: if any event is invalid, nothing is stored.
export async function POST(req: Request) {
  const wait = hit("batch", clientOf(req));
  if (wait !== null) return tooMany(wait);
  if (!(await authorized(req))) {
    return Response.json({ error: "unauthorized" }, { status: 401 });
  }
  const json = await readJson(req);
  if (!json.ok) return Response.json({ error: "bad_json" }, { status: 400 });
  const parsed = batchSchema.safeParse(json.body);
  if (!parsed.success) return Response.json({ error: "invalid", issues: issuesOf(parsed.error) }, { status: 400 });
  const reserved = builtinIssues(parsed.data, (i) => `${i}.`);
  if (reserved.length) return Response.json({ error: "invalid", issues: reserved }, { status: 400 });
  const result = await ingest(await getDb(), parsed.data);
  return Response.json({ stored: result.stored.length, duplicates: result.duplicates.length });
}
