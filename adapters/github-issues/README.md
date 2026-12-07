# GitHub Issues

## What it does

An issue opened or reopened is an open task. Closed as completed, it is done. Closed as not planned or as a
duplicate, or deleted, it is dropped. The project is the repository's name. Task sizes come from the rules and the
daily sync, as for every task.

## Set up

1. Add `GITHUB_WEBHOOK_SECRET` (a long random string) to your host's environment variables, then redeploy.
2. In the repository: Settings, Webhooks, Add webhook. Payload URL `https://<your-world>/api/github`, content type
   `application/json`, the same secret, "Let me select individual events", and tick Issues only.
3. GitHub sends a ping, and the webhook shows a green tick.

Without the variable the endpoint answers 404, so nothing is open by default. GitHub's redeliveries carry the same
delivery id and are stored once.
