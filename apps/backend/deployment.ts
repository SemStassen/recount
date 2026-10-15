import * as Cloudflare from "alchemy/Cloudflare";

export class ClientApiWorker extends Cloudflare.Worker<
  ClientApiWorker,
  Cloudflare.WorkerShape
>()("ClientApi") {}
