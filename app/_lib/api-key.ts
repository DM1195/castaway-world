import { createHash, timingSafeEqual } from "node:crypto";
import { getDb, getSettings } from "../../engine/db";

function digest(text: string): Buffer {
  return createHash("sha256").update(text).digest();
}

export function sameSecret(a: string, b: string): boolean {
  return timingSafeEqual(digest(a), digest(b));
}

export function checkApiKey(authorization: string | null, key: string | undefined): boolean {
  if (!key || !authorization) return false;
  return sameSecret(authorization, `Bearer ${key}`);
}

// The API accepts WORLD_API_KEY from the environment and the key made in setup (owner_settings.api_key).
export async function authorized(req: Request): Promise<boolean> {
  const authorization = req.headers.get("authorization");
  if (checkApiKey(authorization, process.env.WORLD_API_KEY)) return true;
  const settings = await getSettings(await getDb());
  return checkApiKey(authorization, settings.apiKey ?? undefined);
}
