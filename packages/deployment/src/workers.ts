import * as Cloudflare from "@alchemy.run/cloudflare";
import type { MailerShape } from "@recount/notifications-shared";

// Each tag keeps its existing Alchemy resource ID, so renaming a class does not replace a deployed Worker.

export class ApiWorker extends Cloudflare.Worker<
  ApiWorker,
  Cloudflare.WorkerShape
>()("ClientApi") {}

export class McpWorker extends Cloudflare.Worker<
  McpWorker,
  Cloudflare.WorkerShape
>()("Mcp") {}

export class WebWorker extends Cloudflare.Worker<
  WebWorker,
  Cloudflare.WorkerShape
>()("WebApp") {}

export class LandingWorker extends Cloudflare.Worker<
  LandingWorker,
  Cloudflare.WorkerShape
>()("Landing") {}

export class NotificationsWorker extends Cloudflare.Worker<
  NotificationsWorker,
  { [Method in keyof MailerShape]: MailerShape[Method] }
>()("Notifications") {}
