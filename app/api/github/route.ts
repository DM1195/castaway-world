import { getDb } from "../../../engine/db";
import { eventSchema, ingest } from "../../../engine/events";
import { issuesOf } from "../../_lib/events-api";
import { githubEvent, verifyGithub } from "../../_lib/github";
import { clientOf, hit, tooMany } from "../../_lib/rate-limit";

export const dynamic = "force-dynamic";

// GitHub's issue webhooks, signed with GITHUB_WEBHOOK_SECRET instead of the API key (adapters/github-issues).
export async function POST(req: Request) {
  const wait = hit("event", clientOf(req));
  if (wait !== null) return tooMany(wait);
  const secret = process.env.GITHUB_WEBHOOK_SECRET;
  if (!secret) return Response.json({ error: "not_set_up" }, { status: 404 });
  const raw = await req.text();
  if (!verifyGithub(raw, req.headers.get("x-hub-signature-256"), secret)) return Response.json({ error: "unauthorized" }, { status: 401 });
  const kind = req.headers.get("x-github-event") ?? "";
  if (kind === "ping") return Response.json({ status: "pong" });
  let body: unknown;
  try {
    body = JSON.parse(raw);
  } catch {
    return Response.json({ error: "bad_json" }, { status: 400 });
  }
  const event = githubEvent(kind, req.headers.get("x-github-delivery") ?? "", body);
  if (!event) return Response.json({ status: "ignored" }, { status: 202 });
  const parsed = eventSchema.safeParse(event);
  if (!parsed.success) return Response.json({ error: "invalid", issues: issuesOf(parsed.error) }, { status: 400 });
  const result = await ingest(await getDb(), [parsed.data]);
  return result.stored.length ? Response.json({ status: "stored", id: parsed.data.id }, { status: 201 }) : Response.json({ status: "duplicate", id: parsed.data.id });
}
