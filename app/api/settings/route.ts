import { getDb, getSettings } from "../../../engine/db";
import { authorized } from "../../_lib/api-key";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  if (!(await authorized(req))) {
    return Response.json({ error: "unauthorized" }, { status: 401 });
  }
  const { apiKey: _key, ...settings } = await getSettings(await getDb());
  return Response.json(settings);
}
