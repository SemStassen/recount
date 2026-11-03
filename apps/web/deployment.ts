import * as Cloudflare from "@alchemy.run/cloudflare";

// Keep the existing Alchemy resource ID so this naming change does not replace deployed resources.
export class WebWorker extends Cloudflare.Worker<
  WebWorker,
  Cloudflare.WorkerShape
>()("WebApp") {}
