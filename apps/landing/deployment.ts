import * as Cloudflare from "alchemy/Cloudflare";

export class LandingWorker extends Cloudflare.Worker<
  LandingWorker,
  Cloudflare.WorkerShape
>()("Landing") {}
