import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { SESSION_COOKIE, isDemo, sessionOk } from "./auth";

// The passcode check again, inside pages, routes and server actions, so the gate never rests on middleware alone.
export async function isOwner(): Promise<boolean> {
  return sessionOk((await cookies()).get(SESSION_COOKIE)?.value, process.env.OWNER_PASSCODE, isDemo());
}

export async function requireOwner(path: string): Promise<void> {
  if (!(await isOwner())) redirect(`/login?next=${encodeURIComponent(path)}`);
}
