import * as NodeRuntime from "@effect/platform-node/NodeRuntime";
import * as NodeServices from "@effect/platform-node/NodeServices";
import { Effect } from "effect";

import { runCargo } from "./cargo.ts";

const commands = {
  check: ["check", "--package", "screenpipe-engine", "--bin", "screenpipe"],
  lint: [
    "clippy",
    "--no-deps",
    "--package",
    "screenpipe-engine",
    "--bin",
    "screenpipe",
  ],
  test: ["test", "--package", "screenpipe-events", "--lib", "--tests"],
};

const verify = Effect.gen(function* () {
  const command = process.argv.at(2);

  if (
    process.argv.length !== 3 ||
    (command !== "check" && command !== "lint" && command !== "test")
  ) {
    return yield* Effect.die(new Error("Usage: verify.ts check|lint|test"));
  }

  yield* runCargo([...commands[command], "--locked", "--jobs", "1"]);

  return yield* Effect.void;
});

NodeRuntime.runMain(verify.pipe(Effect.provide(NodeServices.layer)));
