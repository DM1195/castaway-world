import { isDemo } from "../../_lib/auth";

export const dynamic = "force-dynamic";

export function GET() {
  return Response.json({ ok: true, mode: isDemo() ? "demo" : "owner" });
}
