# Notifications shared

The server-only `Mailer` contract shared between [runtime-server](../runtime-server/AGENTS.md), [deployment](../deployment/AGENTS.md), the [API Worker](../../apps/api/AGENTS.md) and the [notifications Worker](../../apps/notifications/AGENTS.md).

- [mailer.ts](src/mailer.ts) defines `Mailer` and `MailerShape`.
- Every method returns `Effect.Effect<void>`: infrastructure failures are defects, and callers decide whether a failed send stops their workflow.
