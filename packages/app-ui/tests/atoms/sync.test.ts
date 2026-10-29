import { DeleteActivityCommand } from "@recount/domain/activity";
import { ActivityId, WorkspaceId, generateUuid } from "@recount/kernel";
import { Effect, Fiber, Latch } from "effect";
import { Atom } from "effect/reactivity";
import { afterEach, describe, expect, it, vi } from "vite-plus/test";

import { pushCommand } from "../../src/atoms/sync.ts";
import { AppRpcClient } from "../../src/runtime/rpc-client.ts";

vi.mock(import("../../src/env.ts"), () => ({
  env: {
    VITE_BACKEND_URL: "http://localhost:3001",
    VITE_POSTHOG_KEY: "test-key",
    VITE_POSTHOG_HOST: "https://us.i.posthog.com",
  },
}));

const workspaceId = WorkspaceId.make(generateUuid());

const command = () =>
  DeleteActivityCommand.make({
    input: { id: ActivityId.make(generateUuid()) },
  });

describe(pushCommand, () => {
  afterEach(() => vi.restoreAllMocks());

  it("sends a Command only after the Command before it has an outcome", async () => {
    const sent: Array<string> = [];

    await Effect.runPromise(
      Effect.gen(function* () {
        const releaseFirst = yield* Latch.make();

        // Each push runs its own RPC atom. These stand in for the two requests.
        vi.spyOn(AppRpcClient.runtime, "atom")
          .mockReturnValueOnce(
            Atom.make(
              Effect.gen(function* () {
                sent.push("first");
                yield* releaseFirst.await;
              })
            )
          )
          .mockReturnValueOnce(
            Atom.make(
              Effect.sync(() => {
                sent.push("second");
              })
            )
          );

        const firstPush = yield* Effect.forkChild(
          pushCommand(workspaceId, command())
        );

        const secondPush = yield* Effect.forkChild(
          pushCommand(workspaceId, command())
        );

        yield* Effect.yieldNow;
        expect(sent).toStrictEqual(["first"]);

        yield* releaseFirst.open;
        yield* Fiber.join(firstPush);
        yield* Fiber.join(secondPush);

        expect(sent).toStrictEqual(["first", "second"]);
      })
    );
  });
});
