import { createHmac } from "node:crypto";
import { beforeAll, describe, expect, test } from "vitest";
import { githubEvent, verifyGithub } from "../app/_lib/github";
import { POST as postGithub } from "../app/api/github/route";
import { eventSchema } from "../engine/events";

const SECRET = "s3cret-for-tests";
const sign = (raw: string, secret = SECRET) => `sha256=${createHmac("sha256", secret).update(raw).digest("hex")}`;
const updated = new Date(Date.now() - 3600_000).toISOString();
const issue = (action: string, extra: Record<string, unknown> = {}) => ({
  action,
  issue: { number: 7, title: "  Fix the login page  ", updated_at: updated, state_reason: null, ...extra },
  repository: { name: "repo", full_name: "owner/repo" },
});

beforeAll(() => {
  process.env.DEMO_MODE = "1";
});

describe("github issues", () => {
  test("verifyGithub checks the signature", () => {
    const raw = '{"a":1}';
    const right = sign(raw);
    expect(verifyGithub(raw, right, SECRET)).toBe(true);
    expect(verifyGithub(raw, right.slice(0, -1) + (right.endsWith("0") ? "1" : "0"), SECRET)).toBe(false);
    expect(verifyGithub(raw, null, SECRET)).toBe(false);
    expect(verifyGithub(raw, `sha1=${createHmac("sha1", SECRET).update(raw).digest("hex")}`, SECRET)).toBe(false);
    expect(verifyGithub(raw, "sha256=abc", SECRET)).toBe(false);
  });

  test("an issue opened, closed or reopened becomes a task event", () => {
    const opened = githubEvent("issues", "d-1", issue("opened"));
    expect(opened).toEqual({ id: "github-d-1", type: "task_opened", project: "repo", occurredAt: updated, source: "github", meta: { taskId: "owner/repo#7", title: "Fix the login page" } });
    const closed = (reason: string | null) => githubEvent("issues", "d-2", issue("closed", { state_reason: reason }))?.type;
    expect(closed("completed")).toBe("task_done");
    expect(closed("not_planned")).toBe("task_dropped");
    expect(closed(null)).toBe("task_done");
    expect(githubEvent("issues", "d-3", issue("reopened"))?.type).toBe("task_opened");
    expect(githubEvent("issues", "d-4", issue("labeled"))).toBeNull();
    expect(githubEvent("push", "d-5", issue("opened"))).toBeNull();
    expect(githubEvent("issues", "d-6", issue("opened", { title: "   " }))).toBeNull();
    for (const e of [opened, githubEvent("issues", "d-2", issue("closed", { state_reason: "not_planned" })), githubEvent("issues", "d-3", issue("reopened"))]) {
      expect(eventSchema.safeParse(e).success).toBe(true);
    }
  });

  test("the endpoint is off without a secret, signed with one, and stores a delivery once", async () => {
    const post = (kind: string, delivery: string, body: unknown, signed = true) => {
      const raw = JSON.stringify(body);
      const headers: Record<string, string> = { "content-type": "application/json", "x-github-event": kind, "x-github-delivery": delivery, "x-forwarded-for": "3.3.3.3" };
      if (signed) headers["x-hub-signature-256"] = sign(raw);
      return postGithub(new Request("http://w.test/api/github", { method: "POST", headers, body: raw }));
    };
    delete process.env.GITHUB_WEBHOOK_SECRET;
    expect((await post("issues", "g-1", issue("opened"))).status).toBe(404);
    process.env.GITHUB_WEBHOOK_SECRET = SECRET;
    try {
      expect((await post("issues", "g-1", issue("opened"), false)).status).toBe(401);
      const ping = await post("ping", "g-0", { zen: "hi" });
      expect(ping.status).toBe(200);
      expect(await ping.json()).toEqual({ status: "pong" });
      expect((await post("issues", "g-1", issue("opened"))).status).toBe(201);
      const again = await post("issues", "g-1", issue("opened"));
      expect(again.status).toBe(200);
      expect((await again.json()).status).toBe("duplicate");
      expect((await post("issues", "g-2", issue("labeled"))).status).toBe(202);
    } finally {
      delete process.env.GITHUB_WEBHOOK_SECRET;
    }
  });
});
