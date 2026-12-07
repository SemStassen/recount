import { WorkspaceActor } from "@recount/kernel";
import {
  Cause,
  Duration,
  Effect,
  ErrorReporter,
  FiberSet,
  Option,
  Ref,
  Schema,
} from "effect";

import { CodeExecutor, CodeRunResult } from "#code-executor";
import type { HostFunction } from "#code-executor";
import type { WorkspaceExecutionDependencies } from "#execution";
import type { McpCallRateLimit } from "#rate-limits/mcp-call-rate-limit";

import { checkMcpCall, isOffered } from "./mcp-auth.ts";
import { mcpOperationNames, mcpOperations } from "./mcp-operations.ts";
import type { McpOperationName } from "./mcp-operations.ts";
import { mcpOperationsNamespace } from "./mcp-search.ts";
import {
  codeFailedToolError,
  internalToolError,
  invalidInputToolError,
  mcpOperationLimitToolError,
  McpToolError,
  resultNotJsonToolError,
  runEndedToolError,
  runTimedOutToolError,
} from "./mcp-tool-errors.ts";
import { RequestedMcpResource } from "./requested-mcp-resource.ts";

export const maxMcpOperationsPerRun = 50;

export const maxRunDuration = Duration.seconds(30);

const pendingMcpOperationsWait = Duration.seconds(10);

const McpOperationLogEntry = Schema.Struct({
  operation: Schema.String,
  status: Schema.Literals(["ok", "failed", "pending"]),
  code: Schema.optionalKey(Schema.String),
});

type McpOperationLogEntry = typeof McpOperationLogEntry.Type;

export const ExecuteInput = Schema.Struct({
  code: Schema.String.annotate({
    description:
      "JavaScript, not TypeScript: an async arrow function that returns the result, such as `async () => await recount.listProjects()`.",
  }),
});

export const ExecuteOutput = Schema.Struct({
  result: Schema.optionalKey(Schema.Json),
  error: Schema.optionalKey(McpToolError),
  logs: Schema.optionalKey(Schema.Array(Schema.String)),
  operations: Schema.Array(McpOperationLogEntry).annotate({
    description:
      "Each operation that the code called, in call order. A write with status ok applied, also when the code failed later. A pending write can still apply: check it with a read, and send it again only with its same idempotencyKey.",
  }),
});

/** What crosses into the sandbox: plain JSON, because only an Error's message survives a throw. */
type McpOperationOutcome =
  | { readonly ok: true; readonly value: Schema.Json }
  | { readonly ok: false; readonly error: typeof McpToolError.Type };

type Admission =
  | { readonly isAdmitted: true; readonly logIndex: number }
  | { readonly isAdmitted: false; readonly error: typeof McpToolError.Type };

interface ExecuteRunState {
  readonly callCount: number;
  readonly hasEnded: boolean;
  readonly log: ReadonlyArray<McpOperationLogEntry>;
}

/**
 * The state of one run: the operation count, whether the run ended, and the log. The first call
 * past the limit ends the run, so the log holds at most one entry more than the limit.
 */
const makeExecuteRun = Effect.gen(function* () {
  const state = yield* Ref.make<ExecuteRunState>({
    callCount: 0,
    hasEnded: false,
    log: [],
  });

  const admit = (operation: McpOperationName) =>
    Ref.modify(state, (current): readonly [Admission, ExecuteRunState] => {
      if (current.hasEnded) {
        return [{ isAdmitted: false, error: runEndedToolError }, current];
      }

      if (current.callCount >= maxMcpOperationsPerRun) {
        const error = mcpOperationLimitToolError(maxMcpOperationsPerRun);

        return [
          { isAdmitted: false, error },
          {
            ...current,
            hasEnded: true,
            log: [
              ...current.log,
              { operation, status: "failed", code: error.code },
            ],
          },
        ];
      }

      return [
        { isAdmitted: true, logIndex: current.log.length },
        {
          ...current,
          callCount: current.callCount + 1,
          log: [...current.log, { operation, status: "pending" }],
        },
      ];
    });

  const settle = (logIndex: number, entry: McpOperationLogEntry) =>
    Ref.update(state, (current) => ({
      ...current,
      log: current.log.map((logEntry, index) =>
        index === logIndex ? entry : logEntry
      ),
    }));

  return {
    admit,
    settle,
    end: Ref.update(state, (current) => ({ ...current, hasEnded: true })),
    log: Effect.map(Ref.get(state), ({ log }) => log),
  };
});

const throwFailedOutcomes = (names: ReadonlyArray<string>) => `
for (const name of ${JSON.stringify(names)}) {
  const call = ${mcpOperationsNamespace}[name];
  ${mcpOperationsNamespace}[name] = (...args) => {
    const result = (async () => {
      const outcome = await call(...args);
      if (!outcome.ok) throw Object.assign(new Error(outcome.error.message), outcome.error);
      return outcome.value;
    })();
    result.catch(() => {});
    return result;
  };
}`;

const McpOperationArguments = Schema.Tuple([Schema.optionalKey(Schema.Json)]);

const toLogEntry = (
  operation: McpOperationName,
  outcome: McpOperationOutcome
): McpOperationLogEntry =>
  outcome.ok
    ? { operation, status: "ok" }
    : { operation, status: "failed", code: outcome.error.code };

const callMcpOperation = Effect.fnUntraced(function* (
  name: McpOperationName,
  args: ReadonlyArray<Schema.Json>
) {
  const mcpOperation = mcpOperations[name];

  yield* checkMcpCall(mcpOperation.oauthScope);

  const [input] = yield* Schema.decodeUnknownEffect(McpOperationArguments)(
    args
  ).pipe(Effect.mapError((error) => invalidInputToolError(error.message)));

  return yield* mcpOperation.call(input ?? {});
});

export const executeCode = Effect.fn("McpExecute.executeCode")(function* ({
  code,
}: typeof ExecuteInput.Type) {
  const workspaceActor = yield* WorkspaceActor;
  const requestedMcpResource = yield* RequestedMcpResource;
  const codeExecutor = yield* CodeExecutor;
  const executeRun = yield* makeExecuteRun;

  const mcpOperationFibers = yield* FiberSet.make<McpOperationOutcome>();

  const runPromise = yield* FiberSet.runtimePromise(mcpOperationFibers)<
    WorkspaceExecutionDependencies | WorkspaceActor | McpCallRateLimit
  >();

  const offeredNames = mcpOperationNames.filter((name) =>
    isOffered(
      mcpOperations[name].permissions,
      workspaceActor,
      requestedMcpResource
    )
  );

  const runMcpOperation = Effect.fnUntraced(function* (
    name: McpOperationName,
    args: ReadonlyArray<Schema.Json>
  ) {
    const admission = yield* executeRun.admit(name);

    if (!admission.isAdmitted) {
      return { ok: false, error: admission.error } as const;
    }

    const outcome = yield* callMcpOperation(name, args).pipe(
      Effect.match({
        onFailure: (error): McpOperationOutcome => ({ ok: false, error }),
        onSuccess: (value): McpOperationOutcome => ({ ok: true, value }),
      }),
      Effect.catchDefect((defect) =>
        Effect.logError(Cause.die(defect)).pipe(
          Effect.andThen(ErrorReporter.report(Cause.die(defect))),
          Effect.as<McpOperationOutcome>({
            ok: false,
            error: internalToolError,
          })
        )
      )
    );

    yield* executeRun.settle(admission.logIndex, toLogEntry(name, outcome));

    return outcome;
  });

  const toHostFunction =
    (name: McpOperationName): HostFunction =>
    async (...args) =>
      // The end of the run interrupts a call that is still running. That is the only rejection.
      await runPromise(runMcpOperation(name, args)).catch(
        (): McpOperationOutcome => ({ ok: false, error: runEndedToolError })
      );

  const maybeRunResult = yield* codeExecutor
    .run({
      code,
      namespace: mcpOperationsNamespace,
      functions: Object.fromEntries(
        offeredNames.map((name) => [name, toHostFunction(name)])
      ),
      prelude: throwFailedOutcomes(offeredNames),
      timeout: maxRunDuration,
    })
    .pipe(Effect.timeoutOption(maxRunDuration));

  yield* executeRun.end;

  // Code can return before an operation that it did not await finishes, so wait for it.
  yield* FiberSet.awaitEmpty(mcpOperationFibers).pipe(
    Effect.timeoutOption(pendingMcpOperationsWait)
  );

  const operations = yield* executeRun.log;

  if (Option.isNone(maybeRunResult)) {
    return {
      error: runTimedOutToolError(Duration.toSeconds(maxRunDuration)),
      operations,
    };
  }

  const runResult = maybeRunResult.value;
  const logs = runResult.logs.length > 0 ? { logs: runResult.logs } : {};

  if (CodeRunResult.isAnyOf(["Threw"])(runResult)) {
    return { error: codeFailedToolError(runResult.error), ...logs, operations };
  }

  const maybeResultText = yield* Effect.try(() =>
    JSON.stringify(runResult.result)
  ).pipe(Effect.option);

  const maybeResult = Option.flatMap(
    maybeResultText,
    Schema.decodeOption(Schema.fromJsonString(Schema.Json))
  );

  if (runResult.result !== undefined && Option.isNone(maybeResult)) {
    return { error: resultNotJsonToolError, operations };
  }

  return {
    ...(Option.isSome(maybeResult) && { result: maybeResult.value }),
    ...logs,
    operations,
  };
}, Effect.scoped);
