import * as Cloudflare from "@alchemy.run/cloudflare";
import { uploadsDomainForStage } from "@recount/deployment/domains";
import * as Alchemy from "alchemy";
import * as Output from "alchemy/Output";
import { Effect } from "effect";

// Keep the existing Alchemy resource ID so this naming change does not replace deployed resources.
export class ApiWorker extends Cloudflare.Worker<
  ApiWorker,
  Cloudflare.WorkerShape
>()("ClientApi") {}

/** A local bucket has no domain, so local development serves uploads from the API at this path. */
export const localUploadsPath = "/uploads";

/** Where clients read uploads: the bucket's own domain, or the API in local development. */
export const uploadsUrl = Effect.gen(function* () {
  const stack = yield* Alchemy.Stack;
  const domain = uploadsDomainForStage(stack.stage);

  if (domain !== undefined) {
    return Output.asOutput(`https://${domain}`);
  }

  const apiWorker = yield* ApiWorker;

  return apiWorker.url.pipe(Output.map((url) => `${url}${localUploadsPath}`));
});
