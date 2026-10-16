import { Effect } from "effect";
import { ChildProcess } from "effect/process";

import { sourceDirectory } from "./config.ts";

export const runCargo = (args: ReadonlyArray<string>) =>
  Effect.scoped(
    Effect.gen(function* () {
      const process = yield* ChildProcess.make("cargo", args, {
        cwd: sourceDirectory,
        stdout: "inherit",
        stderr: "inherit",
      });

      const exitCode = yield* process.exitCode;

      if (exitCode !== 0) {
        return yield* Effect.die(
          new Error(`cargo ${args.join(" ")} exited with status ${exitCode}.`)
        );
      }

      return yield* Effect.void;
    })
  );
