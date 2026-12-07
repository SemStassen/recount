import * as Cloudflare from "@alchemy.run/cloudflare";
import { applicationHyperdrive } from "@recount/deployment/database";
import { mcpDomainForStage } from "@recount/deployment/domains";
import { workerPlacement } from "@recount/deployment/placement";
import { ClientApiWorker, McpWorker } from "@recount/deployment/workers";
import { mcpHttpLayer } from "@recount/runtime-server/mcp-http";
import * as Alchemy from "alchemy";
import * as Http from "alchemy/Http";
import { Config, Effect, Layer } from "effect";
import { HttpRouter } from "effect/http";

import { codeExecutorDynamicWorkerLayer } from "./adapters/code-executor.dynamic-worker.ts";
import { mcpCallRateLimitCloudflareLayer } from "./adapters/mcp-call-rate-limit.cloudflare.ts";

export default McpWorker.make(
  Effect.gen(function* () {
    // Props also run during Worker initialization. This guard lets the bundler
    // remove deployment-only configuration and its dependencies from runtime code.
    if (globalThis.__ALCHEMY_RUNTIME__ === true) {
      return { main: import.meta.url };
    }

    const stack = yield* Alchemy.Stack;
    const isLocalDev = yield* Alchemy.ALCHEMY_DEV;
    const domain = mcpDomainForStage(stack.stage);

    return {
      main: import.meta.url,
      name: `mcp-${stack.stage}`,
      domain: domain === undefined ? null : { name: domain },
      workersDev: isLocalDev
        ? true
        : { enabled: false, previewsEnabled: false },
      compatibility: { date: "2026-10-09" },
      placement: workerPlacement,
      dev: { port: 8005, strictPort: true },
      env: {
        API_ORIGIN: Effect.gen(function* () {
          const clientApiWorker = yield* ClientApiWorker;

          // Return the Output to keep the reverse URL dependency late-bound.
          return clientApiWorker.url.as<string>();
        }),
      },
    };
  }),
  Effect.gen(function* () {
    const workerUrl = yield* Cloudflare.Worker.URL;

    const hyperdrive = yield* Cloudflare.Hyperdrive.Connect(
      applicationHyperdrive
    );

    const mcpCallRateLimitLayer = yield* mcpCallRateLimitCloudflareLayer;

    const codeExecutorLayer = yield* codeExecutorDynamicWorkerLayer;

    return {
      // Build inside each invocation so the pool shares the request's lifetime.
      fetch: HttpRouter.toHttpEffect(
        Layer.unwrap(
          Effect.gen(function* () {
            const connectionString = yield* hyperdrive.connectionString;
            const mcpOrigin = yield* workerUrl;

            const apiOrigin = yield* Config.String("API_ORIGIN").pipe(
              Effect.orDie
            );

            return mcpHttpLayer({
              db: { connectionString },
              resourceServer: { mcpOrigin, apiOrigin },
            }).pipe(
              Layer.provide(mcpCallRateLimitLayer),
              Layer.provide(codeExecutorLayer),
              Layer.provide(Http.Platform)
            );
          })
        )
      ).pipe(Effect.flatten),
    };
  }).pipe(Effect.provide(Cloudflare.Hyperdrive.ConnectBinding))
);
