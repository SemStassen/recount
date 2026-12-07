import * as Cloudflare from "@alchemy.run/cloudflare";
import { CoreWorker } from "@recount/deployment/workers";
import { Effect } from "effect";

interface CoreFetcher {
  readonly fetch: (request: Request) => Promise<Response>;
}

/** Binds this Worker to the core and returns its `fetch`. The request passes as it is, with its body stream and its `redirect` mode. */
export const coreFetchViaBinding = Effect.gen(function* () {
  yield* Cloudflare.Workers.bindWorker(CoreWorker);

  return (request: Request) =>
    Effect.gen(function* () {
      // SAFETY: bindWorker declares a service binding under the core's logical ID.
      const env = (yield* Cloudflare.WorkerEnvironment) as Record<
        string,
        CoreFetcher
      >;

      const core = env[CoreWorker.LogicalId];

      if (core === undefined) {
        return yield* Effect.die(new Error("The core binding is missing."));
      }

      return yield* Effect.tryPromise(async () => await core.fetch(request));
    });
});
