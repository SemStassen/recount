import { Context, Schema } from "effect";
import type { Duration, Effect } from "effect";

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

export const CodeRunResult = Schema.TaggedUnion({
  /** `result` is what the code returned. It can be a value that JSON does not hold. */
  Returned: { result: Schema.Unknown, logs: Schema.Array(Schema.String) },
  Threw: { error: Schema.String, logs: Schema.Array(Schema.String) },
});

type CodeRunResult = typeof CodeRunResult.Type;

interface CodeExecutorShape {
  /** Runs model-written code in a sandbox with no network. A failure of the code is `Threw`, not a failure of the Effect. */
  readonly run: (codeRun: CodeRun) => Effect.Effect<CodeRunResult>;
}

export class CodeExecutor extends Context.Service<
  CodeExecutor,
  CodeExecutorShape
>()("@recount/runtime-server/CodeExecutor") {}
