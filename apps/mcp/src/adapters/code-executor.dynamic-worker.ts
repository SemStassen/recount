import * as Cloudflare from "@alchemy.run/cloudflare";
import type { ResolvedProvider } from "@cloudflare/codemode";
import type { WorkerLoader } from "@cloudflare/workers-types";
import { CodeExecutor, CodeRunResult } from "@recount/runtime-server/ports";
import type { HostFunction } from "@recount/runtime-server/ports";
import { Duration, Effect, Layer, Schema } from "effect";

const loaderBindingName = "CODE_EXECUTOR_LOADER";

const decodeArguments = Schema.decodeUnknownSync(Schema.Array(Schema.Json));

const toProviderFunction =
  (hostFunction: HostFunction): ResolvedProvider["fns"][string] =>
  async (...args) =>
    await hostFunction(...decodeArguments(args));

export const codeExecutorDynamicWorkerLayer = Effect.gen(function* () {
  yield* Cloudflare.WorkerLoader(loaderBindingName);

  // SAFETY: Cloudflare supplies the Worker Loader binding declared above.
  const env = (yield* Cloudflare.WorkerEnvironment) as Record<
    typeof loaderBindingName,
    WorkerLoader
  >;

  return Layer.succeed(
    CodeExecutor,
    CodeExecutor.of({
      run: Effect.fn("CodeExecutor.run")(function* ({
        code,
        namespace,
        functions,
        prelude,
        timeout,
      }) {
        // The package imports `cloudflare:workers`, which a deploy cannot load, so load it at run time.
        const { DynamicWorkerExecutor } = yield* Effect.promise(
          async () => await import("@cloudflare/codemode")
        );

        const executor = new DynamicWorkerExecutor({
          loader: env[loaderBindingName],
          globalOutbound: null,
          timeout: Duration.toMillis(timeout),
        });

        const execution = yield* Effect.promise(
          async () =>
            await executor.execute(code, [
              {
                name: namespace,
                fns: Object.fromEntries(
                  Object.entries(functions).map(([name, hostFunction]) => [
                    name,
                    toProviderFunction(hostFunction),
                  ])
                ),
                prelude,
              },
            ])
        );

        const logs = execution.logs ?? [];

        return execution.error === undefined
          ? CodeRunResult.cases.Returned.make({
              result: execution.result,
              logs,
            })
          : CodeRunResult.cases.Threw.make({ error: execution.error, logs });
      }),
    })
  );
});
