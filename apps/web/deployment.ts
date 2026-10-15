import * as Cloudflare from "alchemy/Cloudflare";

export class WebAppWorker extends Cloudflare.Worker<
  WebAppWorker,
  Cloudflare.WorkerShape
>()("WebApp") {}
