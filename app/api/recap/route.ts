import { getDb, getSettings } from "../../../engine/db";
import { periodRange, recap, RecapError, type Period } from "../../../engine/recap";
import { authorized } from "../../_lib/api-key";

export const dynamic = "force-dynamic";

// GET /api/recap?period=week|month[&month=YYYY-MM][&format=text]. JSON by default (its `text` field holds the
// plain-text version); format=text returns only the text. Needs the API key.
export async function GET(req: Request) {
  if (!(await authorized(req))) return Response.json({ error: "unauthorized" }, { status: 401 });
  const params = new URL(req.url).searchParams;
  const period = params.get("period");
  if (period !== "week" && period !== "month") return Response.json({ error: "period must be week or month" }, { status: 400 });
  const month = params.get("month") ?? undefined;
  if (month !== undefined && period !== "month") return Response.json({ error: "month goes with period=month" }, { status: 400 });
  const db = await getDb();
  const now = new Date();
  try {
    const r = await recap(db, periodRange(period as Period, now, (await getSettings(db)).timeZone, month), now);
    if (params.get("format") === "text") return new Response(`${r.text}\n`, { headers: { "content-type": "text/plain; charset=utf-8" } });
    return Response.json(r);
  } catch (error) {
    if (error instanceof RecapError) return Response.json({ error: error.message }, { status: 400 });
    throw error;
  }
}
