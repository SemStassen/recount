import * as Cloudflare from "@alchemy.run/cloudflare";

// Keep the existing Alchemy resource ID so this naming change does not replace deployed resources.
export class ApiWorker extends Cloudflare.Worker<
  ApiWorker,
  Cloudflare.WorkerShape
>()("ClientApi") {}
