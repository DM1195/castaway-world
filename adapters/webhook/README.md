# Webhook

Your world already has a webhook: `POST /api/events`. Anything that can send a web request can log work, so
to-do apps without their own adapter work through Zapier, Make or n8n.

- URL: `https://<your-world>/api/events` (one event) or `/api/events/batch` (a list of up to 500)
- Method: POST
- Headers: `Authorization: Bearer <your API key>` (setup step 4) and `Content-Type: application/json`
- Body: one event, see `example.json` and `docs/event-contract.md`

Use an id that is stable for the thing that happened (for example the to-do app's task id plus "done"). Sending
the same id twice stores it once. Send `task_opened` when a task is made and `task_done` when it is finished, with
the same `meta.taskId`, so side quests can ask for your open tasks.

## Zapier

1. Trigger: your to-do app's "Task completed".
2. Action: "Webhooks by Zapier", event "POST".
3. URL as above, Payload Type `json`, and the data fields from `example.json`, with `id` set to `zapier-` plus the
   task id and "-done", `meta.taskId` to the task id and `meta.title` to the task name.
4. Headers: `Authorization` = `Bearer <your API key>`.

## Make

Add an "HTTP: Make a request" module after your trigger: method POST, the URL above, the two headers, body type
"Raw", content type JSON, and a request content shaped like `example.json`.

## n8n

Add an "HTTP Request" node: method POST, the URL above, "Send Headers" with the Authorization header, "Send Body"
as JSON shaped like `example.json`.

## Todoist

Todoist's own webhooks need a registered Todoist app, so use a glue tool you already have (Make, n8n, Pipedream or
Activepieces, which is open source). Zapier's free plan cannot send web requests.

Make two flows. New task in Todoist: POST to `/api/events` with `type` task_opened. Task completed in Todoist: POST
with `type` task_done. Both use these fields:

| Field | Value |
|---|---|
| `id` | `todoist-<task id>-opened` or `todoist-<task id>-done` |
| `source` | `todoist` |
| `project` | the Todoist project's name |
| `occurredAt` | the time from the trigger, in ISO format |
| `meta.taskId` | the Todoist task id |
| `meta.title` | the task's content |

Test it first with `?dryRun=1` (see Try it).

## Try it

```
curl -X POST https://<your-world>/api/events \
  -H "Authorization: Bearer <your API key>" -H "Content-Type: application/json" \
  -d @adapters/webhook/example.json
```

Add `?dryRun=1` to the URL to see the size the event would count at, without storing it.
