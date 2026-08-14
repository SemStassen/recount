import * as Cloudflare from "alchemy/Cloudflare";

export class BackendWorker extends Cloudflare.Worker<
  BackendWorker,
  Cloudflare.WorkerShape
>()("@recount/BackendWorker") {}
