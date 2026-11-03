import {
  ActivityNotFoundError,
  DeleteActivityCommand,
} from "@recount/domain/activity";
import { ProjectNotFoundError } from "@recount/domain/project";
import {
  ActivityId,
  ProjectId,
  WorkspaceId,
  generateUuid,
} from "@recount/kernel";
import { CommandOutcome } from "@recount/protocol/rpc/v1";
import { Effect, Exit, Fiber, Latch, Layer, Option } from "effect";
import { HttpApiError } from "effect/http-api";
import { AtomRegistry, Reactivity } from "effect/reactivity";
import { TestClock } from "effect/testing";
import { afterEach, describe, expect, it, vi } from "vite-plus/test";

import { workspaceReactivityKeys } from "../../src/atoms/reactivity-keys.ts";
import { isDesktopOutdatedAtom } from "../../src/runtime/desktop-version.ts";
import { AppRpcClient } from "../../src/runtime/rpc-client.ts";
import { CommandOutbox } from "../../src/sync/command-outbox.ts";
import { pendingPushCountAtom } from "../../src/sync/pending-push-count.ts";

vi.mock(import("../../src/env.ts"), () => ({
  env: {
    VITE_BACKEND_URL: "http://localhost:3001",
    VITE_POSTHOG_KEY: "test-key",
    VITE_POSTHOG_HOST: "https://us.i.posthog.com",
  },
}));

type PushCall = (
  tag: "v1/sync/push",
  payload: { readonly commands: ReadonlyArray<DeleteActivityCommand> }
) => Effect.Effect<ReadonlyArray<CommandOutcome>, unknown>;

const workspaceId = WorkspaceId.make(generateUuid());

const push = Effect.fnUntraced(function* (command: DeleteActivityCommand) {
  const commandOutbox = yield* CommandOutbox;

  return yield* commandOutbox.push(workspaceId, [command]);
});

const command = () =>
  DeleteActivityCommand.make({
    input: { id: ActivityId.make(generateUuid()) },
  });

const applied = (pushed: DeleteActivityCommand) => [
  CommandOutcome.cases.Applied.make({ commandId: pushed.commandId }),
];

// Counts the refreshes of one kind of Workspace data while `effect` runs.
const countRefreshes = Effect.fnUntraced(function* <A, E, R>(
  effect: Effect.Effect<A, E, R>
) {
  const reactivity = yield* Reactivity.Reactivity;

  let refreshes = 0;

  const unregister = reactivity.registerUnsafe(
    workspaceReactivityKeys("clients")(workspaceId),
    () => {
      refreshes += 1;
    }
  );

  const exit = yield* Effect.exit(effect);

  unregister();

  return { exit, refreshes };
});

const outboxLayer = (call: PushCall) =>
  CommandOutbox.layer.pipe(
    Layer.provideMerge(
      Layer.mergeAll(
        Layer.succeed(
          AppRpcClient,
          // SAFETY: the tests call only `v1/sync/push`, with the matching payload.
          // oxlint-disable-next-line anti-slop/no-chained-type-assertions, typescript/no-unsafe-type-assertion -- The flat client's overloads cannot be implemented by one fake.
          call as unknown as AppRpcClient["Service"]
        ),
        Reactivity.layer,
        AtomRegistry.layer
      )
    )
  );

describe(CommandOutbox, () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("sends a Command only after the Command before it has an outcome", async () => {
    const sent: Array<string> = [];

    await Effect.runPromise(
      Effect.gen(function* () {
        const releaseFirst = yield* Latch.make();

        const call = vi
          .fn<PushCall>()
          .mockImplementationOnce((_tag, { commands }) =>
            Effect.gen(function* () {
              sent.push("first");
              yield* releaseFirst.await;

              return commands.flatMap(applied);
            })
          )
          .mockImplementationOnce((_tag, { commands }) =>
            Effect.sync(() => {
              sent.push("second");

              return commands.flatMap(applied);
            })
          );

        yield* Effect.gen(function* () {
          const firstPush = yield* Effect.forkChild(push(command()));

          const secondPush = yield* Effect.forkChild(push(command()));

          yield* Effect.yieldNow;
          expect(sent).toStrictEqual(["first"]);

          yield* releaseFirst.open;
          yield* Fiber.join(firstPush);
          yield* Fiber.join(secondPush);

          expect(sent).toStrictEqual(["first", "second"]);
        }).pipe(Effect.provide(outboxLayer(call)));
      })
    );
  });

  it("counts the pushes that have no outcome yet, also the waiting ones", async () => {
    await Effect.runPromise(
      Effect.gen(function* () {
        const releaseFirst = yield* Latch.make();

        const call = vi
          .fn<PushCall>()
          .mockImplementationOnce((_tag, { commands }) =>
            releaseFirst.await.pipe(Effect.as(commands.flatMap(applied)))
          )
          .mockImplementationOnce((_tag, { commands }) =>
            Effect.succeed(commands.flatMap(applied))
          );

        yield* Effect.gen(function* () {
          const atomRegistry = yield* AtomRegistry.AtomRegistry;

          const firstPush = yield* Effect.forkChild(push(command()));

          const secondPush = yield* Effect.forkChild(push(command()));

          yield* Effect.yieldNow;
          expect(atomRegistry.get(pendingPushCountAtom)).toBe(2);

          yield* releaseFirst.open;
          yield* Fiber.join(firstPush);
          yield* Fiber.join(secondPush);

          expect(atomRegistry.get(pendingPushCountAtom)).toBe(0);
        }).pipe(Effect.provide(outboxLayer(call)));
      })
    );
  });

  it("sends a Command again after a push that hangs, before the next Command", async () => {
    const sent: Array<string> = [];

    const call = vi
      .fn<PushCall>()
      .mockReturnValueOnce(
        Effect.gen(function* () {
          sent.push("first");

          return yield* Effect.never;
        })
      )
      .mockImplementationOnce((_tag, { commands }) =>
        Effect.sync(() => {
          sent.push("first again");

          return commands.flatMap(applied);
        })
      )
      .mockImplementationOnce((_tag, { commands }) =>
        Effect.sync(() => {
          sent.push("second");

          return commands.flatMap(applied);
        })
      );

    await Effect.runPromise(
      Effect.gen(function* () {
        const firstPush = yield* Effect.forkChild(push(command()));

        const secondPush = yield* Effect.forkChild(push(command()));

        yield* Effect.yieldNow;
        yield* TestClock.adjust("11 seconds");

        yield* Fiber.join(firstPush);
        yield* Fiber.join(secondPush);

        expect(sent).toStrictEqual(["first", "first again", "second"]);
      }).pipe(Effect.provide(Layer.merge(outboxLayer(call), TestClock.layer())))
    );
  });

  it("does not send a rejected Command again", async () => {
    const deleteActivity = command();

    const rejection = new ActivityNotFoundError({
      activityId: deleteActivity.input.id,
    });

    const call = vi.fn<PushCall>(() =>
      Effect.succeed([
        CommandOutcome.cases.Rejected.make({
          commandId: deleteActivity.commandId,
          error: rejection,
        }),
      ])
    );

    const { exit, refreshes } = await Effect.runPromise(
      countRefreshes(push(deleteActivity)).pipe(
        Effect.provide(outboxLayer(call))
      )
    );

    expect(Exit.findErrorOption(exit)).toStrictEqual(Option.some(rejection));
    expect(call).toHaveBeenCalledOnce();
    expect(refreshes).toBe(0);
  });

  it("sends the Commands of one push in one request and fails with a rejection", async () => {
    const deleteActivity = command();
    const deleteOtherActivity = command();

    const rejection = new ActivityNotFoundError({
      activityId: deleteOtherActivity.input.id,
    });

    const call = vi.fn<PushCall>(() =>
      Effect.succeed([
        ...applied(deleteActivity),
        CommandOutcome.cases.Rejected.make({
          commandId: deleteOtherActivity.commandId,
          error: rejection,
        }),
      ])
    );

    const { exit, refreshes } = await Effect.runPromise(
      countRefreshes(
        Effect.gen(function* () {
          const commandOutbox = yield* CommandOutbox;

          return yield* commandOutbox.push(workspaceId, [
            deleteActivity,
            deleteOtherActivity,
          ]);
        })
      ).pipe(Effect.provide(outboxLayer(call)))
    );

    expect(Exit.findErrorOption(exit)).toStrictEqual(Option.some(rejection));
    expect(call).toHaveBeenCalledOnce();
    expect(call.mock.calls[0]?.[1].commands).toStrictEqual([
      deleteActivity,
      deleteOtherActivity,
    ]);
    // The applied Command changed data, so the screens read it again.
    expect(refreshes).toBe(1);
  });

  it("refreshes the Workspace's data after an applied push", async () => {
    const call = vi.fn<PushCall>((_tag, { commands }) =>
      Effect.succeed(commands.flatMap(applied))
    );

    const { exit, refreshes } = await Effect.runPromise(
      countRefreshes(push(command())).pipe(Effect.provide(outboxLayer(call)))
    );

    expect(Exit.isSuccess(exit)).toBe(true);
    expect(refreshes).toBe(1);
  });

  it("refreshes the Workspace's data when a push's outcome stays unknown", async () => {
    const call = vi.fn<PushCall>(() =>
      Effect.fail(new HttpApiError.InternalServerError())
    );

    const { exit, refreshes } = await Effect.runPromise(
      Effect.gen(function* () {
        const counted = yield* Effect.forkChild(
          countRefreshes(push(command()))
        );

        yield* TestClock.adjust("1 minute");

        return yield* Fiber.join(counted);
      }).pipe(Effect.provide(Layer.merge(outboxLayer(call), TestClock.layer())))
    );

    expect(Exit.isFailure(exit)).toBe(true);
    expect(call).toHaveBeenCalledTimes(4);
    expect(refreshes).toBe(1);
  });

  it("dies when the server rejects a Command with a failure the Command does not declare", async () => {
    const deleteActivity = command();

    const call = vi.fn<PushCall>(() =>
      Effect.succeed([
        CommandOutcome.cases.Rejected.make({
          commandId: deleteActivity.commandId,
          error: new ProjectNotFoundError({
            projectId: ProjectId.make(generateUuid()),
          }),
        }),
      ])
    );

    const exit = await Effect.runPromiseExit(
      push(deleteActivity).pipe(Effect.provide(outboxLayer(call)))
    );

    expect(Exit.hasDies(exit)).toBe(true);
  });

  it("does not send a Command again after the server refuses an outdated build", async () => {
    const fetch = vi
      .fn<typeof globalThis.fetch>()
      .mockResolvedValue(new Response(null, { status: 426 }));

    vi.stubGlobal("fetch", fetch);

    const isDesktopOutdated = await Effect.runPromise(
      Effect.gen(function* () {
        yield* Effect.exit(push(command()));

        const atomRegistry = yield* AtomRegistry.AtomRegistry;

        return atomRegistry.get(isDesktopOutdatedAtom);
      }).pipe(
        Effect.provide(
          CommandOutbox.layer.pipe(
            Layer.provideMerge(AppRpcClient.layer),
            Layer.provideMerge(
              Layer.mergeAll(Reactivity.layer, AtomRegistry.layer)
            )
          )
        )
      )
    );

    expect(fetch).toHaveBeenCalledOnce();
    expect(isDesktopOutdated).toBe(true);
  });
});
