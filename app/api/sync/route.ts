import { getDb } from "../../../engine/db";
import { applySync, SyncInputError, syncPostSchema, syncSummary } from "../../../engine/sync";
import { authorized } from "../../_lib/api-key";
import { issuesOf, readJson } from "../../_lib/events-api";

export const dynamic = "force-dynamic";

// The daily-sync's endpoint. GET ?since=<ISO time> returns attempts finished after it; POST takes the plan,
// items and edit-drill scores. Both need the API key.
export async function GET(req: Request) {
  if (!(await authorized(req))) return Response.json({ error: "unauthorized" }, { status: 401 });
  const raw = new URL(req.url).searchParams.get("since");
  const since = raw ? new Date(raw) : null;
  if (since && Number.isNaN(since.getTime())) return Response.json({ error: "since must be an ISO time" }, { status: 400 });
  return Response.json(await syncSummary(await getDb(), since));
}

export async function POST(req: Request) {
  if (!(await authorized(req))) return Response.json({ error: "unauthorized" }, { status: 401 });
  const json = await readJson(req);
  if (!json.ok) return Response.json({ error: "body must be JSON" }, { status: 400 });
  const body = syncPostSchema.safeParse(json.body);
  if (!body.success) return Response.json({ error: "invalid body", issues: issuesOf(body.error) }, { status: 400 });
  try {
    return Response.json(await applySync(await getDb(), body.data));
  } catch (error) {
    if (error instanceof SyncInputError) return Response.json({ error: error.message }, { status: 400 });
    throw error;
  }
}
