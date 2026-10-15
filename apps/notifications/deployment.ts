import type { MailerShape } from "@recount/notifications-shared";
import * as Cloudflare from "alchemy/Cloudflare";

export class NotificationsWorker extends Cloudflare.Worker<
  NotificationsWorker,
  { [Method in keyof MailerShape]: MailerShape[Method] }
>()("Notifications") {}
