import * as Alchemy from "alchemy";
import * as Cloudflare from "alchemy/Cloudflare";
import * as Neon from "alchemy/Neon";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";

import { BackendWorker } from "./apps/backend/deployment.ts";
import BackendWorkerLayer from "./apps/backend/src/worker.ts";
import { Database, Hyperdrive } from "./infra/database.ts";

export default Alchemy.Stack(
  "Recount",
  {
    providers: Layer.mergeAll(Cloudflare.providers(), Neon.providers()),
    state: Cloudflare.state(),
  },
  Effect.gen(function* () {
    yield* Database;
    yield* Hyperdrive;

    const backendWorker = yield* BackendWorker.pipe(
      Effect.provide(BackendWorkerLayer)
    );

    return {
      backendWorker: {
        url: backendWorker.url,
      },
    };
  }).pipe(Effect.provide(Alchemy.RuntimeContext.phantom))
);
