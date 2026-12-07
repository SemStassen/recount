import { Context } from "effect";
import type { Duration, Effect, Schema } from "effect";

/** A host function receives the JSON arguments of a sandbox call and returns a JSON value. */
export type HostFunction = (
  ...args: ReadonlyArray<Schema.Json>
) => Promise<Schema.Json>;

interface CodeRun {
  readonly code: string;
  /** The global of the sandbox code that holds `functions`. */
  readonly namespace: string;
  readonly functions: Readonly<Record<string, HostFunction>>;
  /** JavaScript that runs in the sandbox after the namespace exists and before the code. */
  readonly prelude: string;
  readonly timeout: Duration.Duration;
}

interface CodeRunResult {
  /** What the code returned. It can be a value that JSON does not hold. */
  readonly result?: unknown;
  readonly error?: string;
  readonly logs?: ReadonlyArray<string>;
}

interface CodeExecutorShape {
  /** Runs model-written code in a sandbox with no network. A failure of the code is `error`, not a failure of the Effect. */
  readonly run: (codeRun: CodeRun) => Effect.Effect<CodeRunResult>;
}

export class CodeExecutor extends Context.Service<
  CodeExecutor,
  CodeExecutorShape
>()("@recount/runtime-server/CodeExecutor") {}
