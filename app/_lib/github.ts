import { createHmac, timingSafeEqual } from "node:crypto";

// Checks GitHub's X-Hub-Signature-256 header ("sha256=" + hex HMAC-SHA256 of the raw body with the secret).
export function verifyGithub(raw: string, header: string | null, secret: string): boolean {
  if (!header || !header.startsWith("sha256=")) return false;
  const got = Buffer.from(header);
  const want = Buffer.from(`sha256=${createHmac("sha256", secret).update(raw).digest("hex")}`);
  return got.length === want.length && timingSafeEqual(got, want);
}

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);

// One GitHub webhook delivery as a World event (before eventSchema), or null when it is not a task change.
export function githubEvent(kind: string, delivery: string, body: unknown): Record<string, unknown> | null {
  if (kind !== "issues" || !/^[A-Za-z0-9-]{1,100}$/.test(delivery) || !isObject(body)) return null;
  const { action, issue, repository } = body;
  if (typeof action !== "string" || !isObject(issue) || !isObject(repository)) return null;
  if (typeof issue.number !== "number" || typeof issue.title !== "string" || !issue.title.trim() || typeof issue.updated_at !== "string") return null;
  if (typeof repository.name !== "string" || typeof repository.full_name !== "string") return null;
  let type: "task_opened" | "task_done" | "task_dropped";
  if (action === "opened" || action === "reopened") type = "task_opened";
  else if (action === "closed") type = issue.state_reason === "not_planned" || issue.state_reason === "duplicate" ? "task_dropped" : "task_done";
  else if (action === "deleted") type = "task_dropped";
  else return null;
  return {
    id: `github-${delivery}`,
    type,
    project: repository.name.slice(0, 64),
    occurredAt: issue.updated_at,
    source: "github",
    meta: { taskId: `${repository.full_name}#${issue.number}`, title: issue.title.trim().slice(0, 300) },
  };
}
