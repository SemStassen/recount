import * as Cloudflare from "@alchemy.run/cloudflare";

export class LandingWorker extends Cloudflare.Worker<
  LandingWorker,
  Cloudflare.WorkerShape
>()("Landing") {}
