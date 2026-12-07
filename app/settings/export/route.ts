import { getDb } from "../../../engine/db";
import { exportAll } from "../../../engine/setup";
import { isOwner } from "../../_lib/owner";

export const dynamic = "force-dynamic";

// Everything in one JSON file. Not under /api: the owner's passcode cookie protects it, checked here and in middleware.ts.
export async function GET() {
  if (!(await isOwner())) return Response.json({ error: "unauthorized" }, { status: 401 });
  const data = await exportAll(await getDb());
  return new Response(JSON.stringify(data, null, 2), {
    headers: {
      "content-type": "application/json; charset=utf-8",
      "content-disposition": `attachment; filename="world-export-${data.exportedAt.slice(0, 10)}.json"`,
      "cache-control": "no-store",
    },
  });
}
