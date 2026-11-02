import * as Cloudflare from "@alchemy.run/cloudflare";
import type { MailerShape } from "@recount/notifications-shared";

export class NotificationsWorker extends Cloudflare.Worker<
  NotificationsWorker,
  { [Method in keyof MailerShape]: MailerShape[Method] }
>()("Notifications") {}
