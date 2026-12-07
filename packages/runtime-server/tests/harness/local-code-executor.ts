import { runInNewContext } from "node:vm";

import { normalizeCode } from "@cloudflare/codemode";
import { Effect, Layer, Schema } from "effect";

import { CodeExecutor, CodeRunResult } from "#code-executor";

type CodeRun = Parameters<CodeExecutor["Service"]["run"]>[0];

const decodeArguments = Schema.decodeUnknownSync(Schema.Array(Schema.Json));

/** A namespace as a Dynamic Worker builds it: a prelude property first, then a host call with copied arguments. */
const makeNamespace = ({ functions }: CodeRun) =>
  new Proxy<Partial<CodeRun["functions"]>>(
    {},
    {
      get: (target, name) => {
        const key = String(name);
        const hostFunction = functions[key];

        if (Object.hasOwn(target, key)) {
          return target[key];
        }

        return hostFunction === undefined
          ? undefined
          : async (...args: ReadonlyArray<Schema.Json>) =>
              structuredClone(
                await hostFunction(...decodeArguments(structuredClone(args)))
              );
      },
    }
  );

/**
 * Runs code in a new V8 context of this process, with the namespace and prelude of the
 * Dynamic Worker executor. It is not a sandbox, it ignores the timeout, and the code can await
 * forever.
 */
export const codeExecutorLocalLayer = Layer.succeed(
  CodeExecutor,
  CodeExecutor.of({
    run: Effect.fnUntraced(function* (codeRun) {
      const outcome = yield* Effect.promise(async () => {
        const value: unknown = await runInNewContext(
          `(async () => {
            try {
              ${codeRun.prelude}
              return {
                _tag: "Returned",
                result: await (${normalizeCode(codeRun.code)})(),
                logs: [],
              };
            } catch (error) {
              return { _tag: "Threw", error: error.message, logs: [] };
            }
          })()`,
          { [codeRun.namespace]: makeNamespace(codeRun) }
        );

        return value;
      });

      return yield* Schema.decodeUnknownEffect(CodeRunResult)(outcome).pipe(
        Effect.orDie
      );
    }),
  })
);
