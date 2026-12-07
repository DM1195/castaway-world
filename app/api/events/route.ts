import { getDb } from "../../../engine/db";
import { eventSchema, existingIds, ingest } from "../../../engine/events";
import { previewSize } from "../../../engine/tasks";
import { authorized } from "../../_lib/api-key";
import { builtinIssues, issuesOf, readJson } from "../../_lib/events-api";
import { clientOf, hit, tooMany } from "../../_lib/rate-limit";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  const wait = hit("event", clientOf(req));
  if (wait !== null) return tooMany(wait);
  if (!(await authorized(req))) {
    return Response.json({ error: "unauthorized" }, { status: 401 });
  }
  const json = await readJson(req);
  if (!json.ok) return Response.json({ error: "bad_json" }, { status: 400 });
  const parsed = eventSchema.safeParse(json.body);
  if (!parsed.success) return Response.json({ error: "invalid", issues: issuesOf(parsed.error) }, { status: 400 });
  const event = parsed.data;
  const reserved = builtinIssues([event], () => "");
  if (reserved.length) return Response.json({ error: "invalid", issues: reserved }, { status: 400 });
  const db = await getDb();
  if (new URL(req.url).searchParams.get("dryRun") === "1") {
    const duplicate = (await existingIds(db, [event.id])).has(event.id);
    const size = duplicate ? null : await previewSize(db, event);
    return Response.json({ status: "dry_run", id: event.id, duplicate, size });
  }
  const result = await ingest(db, [event]);
  return result.stored.length
    ? Response.json({ status: "stored", id: event.id }, { status: 201 })
    : Response.json({ status: "duplicate", id: event.id });
}
