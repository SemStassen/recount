import * as Cloudflare from "alchemy/Cloudflare";

// Keep the existing Alchemy resource ID to preserve deployment ownership.
export class ClientApiWorker extends Cloudflare.Worker<
  ClientApiWorker,
  Cloudflare.WorkerShape
>()("@recount/BackendWorker") {}
