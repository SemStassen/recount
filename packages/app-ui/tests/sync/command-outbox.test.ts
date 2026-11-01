import {
  ActivityNotFoundError,
  DeleteActivityCommand,
} from "@recount/domain/activity";
import { ActivityId, WorkspaceId, generateUuid } from "@recount/kernel";
import { Effect, Fiber, Latch, Layer } from "effect";
import { Atom } from "effect/reactivity";
import { TestClock } from "effect/testing";
import { afterEach, describe, expect, it, vi } from "vite-plus/test";

import { appAtomRegistry } from "../../src/atoms/registry.ts";
import { isDesktopOutdatedAtom } from "../../src/runtime/desktop-version.ts";
import { AppRpcClient } from "../../src/runtime/rpc-client.ts";
import { CommandOutbox } from "../../src/sync/command-outbox.ts";

vi.mock(import("../../src/env.ts"), () => ({
  env: {
    VITE_BACKEND_URL: "http://localhost:3001",
    VITE_POSTHOG_KEY: "test-key",
    VITE_POSTHOG_HOST: "https://us.i.posthog.com",
  },
}));

const workspaceId = WorkspaceId.make(generateUuid());

const push = Effect.fnUntraced(function* (
  command: ReturnType<typeof DeleteActivityCommand.make>
) {
  const commandOutbox = yield* CommandOutbox;

  return yield* commandOutbox.push(workspaceId, command);
});

const command = () =>
  DeleteActivityCommand.make({
    input: { id: ActivityId.make(generateUuid()) },
  });

describe(CommandOutbox, () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    appAtomRegistry.set(isDesktopOutdatedAtom, false);
  });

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

        const firstPush = yield* Effect.forkChild(push(command()));

        const secondPush = yield* Effect.forkChild(push(command()));

        yield* Effect.yieldNow;
        expect(sent).toStrictEqual(["first"]);

        yield* releaseFirst.open;
        yield* Fiber.join(firstPush);
        yield* Fiber.join(secondPush);

        expect(sent).toStrictEqual(["first", "second"]);
      }).pipe(Effect.provide(CommandOutbox.layer))
    );
  });

  it("sends a Command again after a push that hangs, before the next Command", async () => {
    const sent: Array<string> = [];

    await Effect.runPromise(
      Effect.gen(function* () {
        vi.spyOn(AppRpcClient.runtime, "atom")
          .mockReturnValueOnce(
            Atom.make(
              Effect.gen(function* () {
                sent.push("first");

                return yield* Effect.never;
              })
            )
          )
          .mockReturnValueOnce(
            Atom.make(
              Effect.sync(() => {
                sent.push("first again");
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

        const firstPush = yield* Effect.forkChild(push(command()));

        const secondPush = yield* Effect.forkChild(push(command()));

        yield* Effect.yieldNow;
        yield* TestClock.adjust("31 seconds");

        yield* Fiber.join(firstPush);
        yield* Fiber.join(secondPush);

        expect(sent).toStrictEqual(["first", "first again", "second"]);
      }).pipe(
        Effect.provide(Layer.merge(CommandOutbox.layer, TestClock.layer()))
      )
    );
  });

  it("does not send a rejected Command again", async () => {
    const sent: Array<string> = [];

    await Effect.runPromise(
      Effect.gen(function* () {
        const deleteActivity = command();

        const rejection = new ActivityNotFoundError({
          activityId: deleteActivity.input.id,
        });

        vi.spyOn(AppRpcClient.runtime, "atom").mockReturnValue(
          Atom.make(
            Effect.gen(function* () {
              sent.push("delete");

              return yield* rejection;
            })
          )
        );

        const error = yield* Effect.flip(push(deleteActivity));

        expect(error).toBe(rejection);
        expect(sent).toStrictEqual(["delete"]);
      }).pipe(Effect.provide(CommandOutbox.layer))
    );
  });

  it("does not send a Command again after the server refuses an outdated build", async () => {
    const fetch = vi
      .fn<typeof globalThis.fetch>()
      .mockResolvedValue(new Response(null, { status: 426 }));

    vi.stubGlobal("fetch", fetch);

    await Effect.runPromiseExit(
      push(command()).pipe(Effect.provide(CommandOutbox.layer))
    );

    expect(fetch).toHaveBeenCalledOnce();
    expect(appAtomRegistry.get(isDesktopOutdatedAtom)).toBe(true);
  });
});
