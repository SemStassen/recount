import { assert, describe, it } from "@effect/vitest";
import { Effect } from "effect";

import type { TrackerController } from "./controller.ts";
import { createTrackerRpcHandler } from "./rpc.ts";

const status = {
  capturePreference: "paused",
  authorization: "signedOut",
  collector: "stopped",
  historyAvailability: "unauthorized",
} as const;

const controller = {
  getStatus: Effect.succeed(status),
  setCapturePreference: () => Effect.succeed(status),
  updateAuthorization: () => Effect.succeed(status),
  retryCollector: Effect.succeed(status),
  getActivitySummary: () => Effect.succeed({ apps: [] }),
  shutdown: Effect.void,
} as TrackerController;

describe("tracker RPC boundary", () => {
  it.effect("requires its own IPC bearer token", () =>
    Effect.gen(function* () {
      const handle = createTrackerRpcHandler(controller, "ipc-secret");
      assert.deepStrictEqual(
        yield* handle(undefined, { method: "getStatus", payload: {} }),
        { status: 401, body: { ok: false, error: "unauthorized" } }
      );
      assert.deepStrictEqual(
        yield* handle("Bearer user-session-token", {
          method: "getStatus",
          payload: {},
        }),
        { status: 401, body: { ok: false, error: "unauthorized" } }
      );
      assert.deepStrictEqual(
        yield* handle("Bearer ipc-secret", {
          method: "getStatus",
          payload: {},
        }),
        { status: 200, body: { ok: true, value: status } }
      );
    })
  );

  it.effect("rejects malformed operation payloads at the boundary", () =>
    Effect.gen(function* () {
      const handle = createTrackerRpcHandler(controller, "ipc-secret");
      const reply = yield* handle("Bearer ipc-secret", {
        method: "setCapturePreference",
        payload: { preference: "sometimes" },
      });
      assert.deepStrictEqual(reply, {
        status: 400,
        body: { ok: false, error: "invalidRequest" },
      });
    })
  );
});
