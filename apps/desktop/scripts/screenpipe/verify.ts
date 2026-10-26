import * as NodeRuntime from "@effect/platform-node/NodeRuntime";
import * as NodeServices from "@effect/platform-node/NodeServices";
import { Effect } from "effect";

import { runCargo } from "./cargo.ts";

const commands = {
  check: [["check", "--package", "screenpipe-engine", "--bin", "screenpipe"]],
  lint: [
    [
      "clippy",
      "--no-deps",
      "--package",
      "screenpipe-engine",
      "--bin",
      "screenpipe",
    ],
  ],
  test: [["test", "--package", "screenpipe-events", "--lib", "--tests"]],
  "test-lifecycle": [
    // Linker metrics are process-wide. Run cases in series, so each assertion sees its own actor.
    [
      "test",
      "--release",
      "--package",
      "screenpipe-engine",
      "--test",
      "frame_linker_actor_integration",
      "--",
      "--test-threads=1",
    ],
    [
      "test",
      "--release",
      "--package",
      "screenpipe-engine",
      "--lib",
      "focus_aware_controller::tests::",
    ],
    [
      "test",
      "--release",
      "--package",
      "screenpipe-engine",
      "--lib",
      "accessibility_capture::tests::",
    ],
    [
      "test",
      "--release",
      "--package",
      "screenpipe-a11y",
      "--lib",
      "platform::macos::tests::event_tap_stop_",
    ],
    [
      "test",
      "--release",
      "--package",
      "screenpipe-screen",
      "--lib",
      "monitor::tests::capture_stop_drains_a_canceled_blocking_screenshot",
    ],
  ],
} satisfies Record<string, Array<[string, ...Array<string>]>>;

const verify = Effect.gen(function* () {
  const command = process.argv.at(2);

  if (
    process.argv.length !== 3 ||
    (command !== "check" &&
      command !== "lint" &&
      command !== "test" &&
      command !== "test-lifecycle")
  ) {
    return yield* Effect.die(
      new Error("Usage: verify.ts check|lint|test|test-lifecycle")
    );
  }

  for (const [subcommand, ...args] of commands[command]) {
    yield* runCargo([subcommand, "--locked", "--jobs", "1", ...args]);
  }

  return yield* Effect.void;
});

NodeRuntime.runMain(verify.pipe(Effect.provide(NodeServices.layer)));
