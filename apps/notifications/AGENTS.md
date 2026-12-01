# Notifications

The Cloudflare Worker that renders and sends email for the [API Worker](../api/AGENTS.md). It implements [`Mailer`](../../packages/notifications-shared/src/mailer.ts).

- [worker.ts](src/worker.ts) wires the `NotificationsWorker` RPC methods. Locally it logs email with [console delivery](src/email-delivery.console.ts). In deployed stages it sends through [Cloudflare Email Sending](src/email-delivery.cloudflare.ts).
- [mailer.tsx](src/mailer.tsx) renders the templates in [emails/](src/emails) to HTML and plain text and hands them to `EmailDelivery`.
- Local logs contain secrets (OTPs and invitation links).
