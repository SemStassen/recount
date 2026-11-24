import {
  ActivityNotFoundError,
  DeleteActivityCommand,
} from "@recount/domain/activity";
import { CreateFileCommand } from "@recount/domain/file";
import { ProjectNotFoundError } from "@recount/domain/project";
import type { WorkspaceCommandEnvelope } from "@recount/domain/sync";
import {
  ActivityId,
  ProjectId,
  WorkspaceId,
  generateUuid,
} from "@recount/kernel";
import type { CommandId } from "@recount/kernel";
import { CommandOutcome } from "@recount/protocol/rpc";
import { Effect, Exit, Fiber, Latch, Layer, Option } from "effect";
import { HttpApiError } from "effect/http-api";
import { AtomRegistry, Reactivity } from "effect/reactivity";
import { TestClock } from "effect/testing";
import { describe, expect, it, vi } from "vite-plus/test";

import { workspaceReactivityKeys } from "../../src/atoms/reactivity-keys.ts";
import { AppRpcClient } from "../../src/runtime/app-rpc-client.ts";
import { isDesktopOutdatedAtom } from "../../src/runtime/is-desktop-outdated-atom.ts";
import { CommandOutbox } from "../../src/sync/command-outbox.ts";
import {
  fakeAppRpcClient,
  refuseOutdatedDesktop,
} from "../harness/app-rpc-client.ts";
import type {
  AppRpcClientFake,
  AppRpcHandler,
} from "../harness/app-rpc-client.ts";

vi.mock(import("../../src/env.ts"), () => ({
  env: {
    VITE_BACKEND_URL: "http://localhost:3001",
    VITE_POSTHOG_KEY: "test-key",
    VITE_POSTHOG_HOST: "https://us.i.posthog.com",
  },
}));

const workspaceId = WorkspaceId.make(generateUuid());

const push = Effect.fnUntraced(function* (command: DeleteActivityCommand) {
  const commandOutbox = yield* CommandOutbox;

  return yield* commandOutbox.push(workspaceId, [command]);
});

const command = () =>
  DeleteActivityCommand.make({
    activityId: ActivityId.make(generateUuid()),
  });

const applied = ({ commandId }: { readonly commandId: CommandId }) => [
  CommandOutcome.cases.Applied.make({ commandId, result: null }),
];

const rejectedWith =
  (error: Extract<CommandOutcome, { _tag: "Rejected" }>["error"]) =>
  ({ commandId }: { readonly commandId: CommandId }) =>
    CommandOutcome.cases.Rejected.make({ commandId, error });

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

const outboxLayer = (appRpcClient: AppRpcClientFake) =>
  CommandOutbox.layer.pipe(
    Layer.provideMerge(
      Layer.mergeAll(appRpcClient.layer, Reactivity.layer, AtomRegistry.layer)
    )
  );

const fakePush = (handler: AppRpcHandler<"sync/push">) =>
  fakeAppRpcClient({ "sync/push": handler });

describe(CommandOutbox, () => {
  it("sends a Command only after the Command before it has an outcome", async () => {
    const sent: Array<string> = [];

    await Effect.runPromise(
      Effect.gen(function* () {
        const releaseFirst = yield* Latch.make();

        const handler = vi
          .fn<AppRpcHandler<"sync/push">>()
          .mockImplementationOnce(({ commands }) =>
            Effect.gen(function* () {
              sent.push("first");
              yield* releaseFirst.await;

              return commands.flatMap(applied);
            })
          )
          .mockImplementationOnce(({ commands }) =>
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
        }).pipe(Effect.provide(outboxLayer(fakePush(handler))));
      })
    );
  });

  it("sends the same Command again after a push that hangs, before the next Command", async () => {
    const sent: Array<string> = [];

    const handler = vi
      .fn<AppRpcHandler<"sync/push">>()
      .mockReturnValueOnce(
        Effect.gen(function* () {
          sent.push("first");

          return yield* Effect.never;
        })
      )
      .mockImplementationOnce(({ commands }) =>
        Effect.sync(() => {
          sent.push("first again");

          return commands.flatMap(applied);
        })
      )
      .mockImplementationOnce(({ commands }) =>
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

        const [hung, resent] = handler.mock.calls.map(
          ([{ commands }]) => commands
        );

        expect(resent).toStrictEqual(hung);
      }).pipe(
        Effect.provide(
          Layer.merge(outboxLayer(fakePush(handler)), TestClock.layer())
        )
      )
    );
  });

  it("does not send a rejected Command again", async () => {
    const deleteActivity = command();

    const rejection = new ActivityNotFoundError({
      activityId: deleteActivity.activityId,
    });

    const appRpcClient = fakePush(({ commands }) =>
      Effect.succeed(commands.map(rejectedWith(rejection)))
    );

    const { exit, refreshes } = await Effect.runPromise(
      countRefreshes(push(deleteActivity)).pipe(
        Effect.provide(outboxLayer(appRpcClient))
      )
    );

    expect(Exit.findErrorOption(exit)).toStrictEqual(Option.some(rejection));
    expect(appRpcClient.calls).toHaveLength(1);
    expect(refreshes).toBe(0);
  });

  it("sends the Commands of one push in one request and fails with a rejection", async () => {
    const deleteActivity = command();
    const deleteOtherActivity = command();

    const rejection = new ActivityNotFoundError({
      activityId: deleteOtherActivity.activityId,
    });

    let pushed: ReadonlyArray<WorkspaceCommandEnvelope> = [];

    const appRpcClient = fakePush(({ commands }) =>
      Effect.sync(() => {
        pushed = commands;

        return commands.map(({ commandId }, index) =>
          index === 0
            ? CommandOutcome.cases.Applied.make({ commandId, result: null })
            : CommandOutcome.cases.Rejected.make({
                commandId,
                error: rejection,
              })
        );
      })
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
      ).pipe(Effect.provide(outboxLayer(appRpcClient)))
    );

    expect(Exit.findErrorOption(exit)).toStrictEqual(Option.some(rejection));
    expect(appRpcClient.calls).toHaveLength(1);
    expect(pushed.map((envelope) => envelope.command)).toStrictEqual([
      deleteActivity,
      deleteOtherActivity,
    ]);
    expect(refreshes).toBe(1);
  });

  it("refreshes the Workspace's data after an applied push", async () => {
    const appRpcClient = fakePush(({ commands }) =>
      Effect.succeed(commands.flatMap(applied))
    );

    const { exit, refreshes } = await Effect.runPromise(
      countRefreshes(push(command())).pipe(
        Effect.provide(outboxLayer(appRpcClient))
      )
    );

    expect(Exit.isSuccess(exit)).toBe(true);
    expect(refreshes).toBe(1);
  });

  it("refreshes the Workspace's data when a push's outcome stays unknown", async () => {
    const appRpcClient = fakePush(() =>
      Effect.fail(new HttpApiError.InternalServerError())
    );

    const { exit, refreshes } = await Effect.runPromise(
      Effect.gen(function* () {
        const counted = yield* Effect.forkChild(
          countRefreshes(push(command()))
        );

        yield* TestClock.adjust("1 minute");

        return yield* Fiber.join(counted);
      }).pipe(
        Effect.provide(
          Layer.merge(outboxLayer(appRpcClient), TestClock.layer())
        )
      )
    );

    expect(Exit.isFailure(exit)).toBe(true);
    expect(appRpcClient.calls).toHaveLength(4);
    expect(refreshes).toBe(1);
  });

  it("answers the result of a sent Command, sending the same Command id again after a send that hangs", async () => {
    const handler = vi
      .fn<AppRpcHandler<"sync/push">>()
      .mockReturnValueOnce(Effect.never)
      .mockImplementationOnce(({ commands }) =>
        Effect.succeed(
          commands.map(({ commandId }) =>
            CommandOutcome.cases.Applied.make({
              commandId,
              result: { signedUploadUrl: "https://storage.test/upload" },
            })
          )
        )
      );

    const result = await Effect.runPromise(
      Effect.gen(function* () {
        const commandOutbox = yield* CommandOutbox;

        const send = yield* Effect.forkChild(
          commandOutbox.send(
            workspaceId,
            CreateFileCommand,
            CreateFileCommand.make({ contentType: "image/png" })
          )
        );

        yield* Effect.yieldNow;
        yield* TestClock.adjust("61 seconds");

        return yield* Fiber.join(send);
      }).pipe(
        Effect.provide(
          Layer.merge(outboxLayer(fakePush(handler)), TestClock.layer())
        )
      )
    );

    const [hung, resent] = handler.mock.calls.map(([{ commands }]) => commands);

    expect(resent).toStrictEqual(hung);
    expect(result).toStrictEqual({
      signedUploadUrl: "https://storage.test/upload",
    });
  });

  it("dies when the server rejects a Command with a failure the Command does not declare", async () => {
    const deleteActivity = command();

    const appRpcClient = fakePush(({ commands }) =>
      Effect.succeed(
        commands.map(
          rejectedWith(
            new ProjectNotFoundError({
              projectId: ProjectId.make(generateUuid()),
            })
          )
        )
      )
    );

    const exit = await Effect.runPromiseExit(
      push(deleteActivity).pipe(Effect.provide(outboxLayer(appRpcClient)))
    );

    expect(Exit.hasDies(exit)).toBe(true);
  });

  it("does not send a Command again after the server refuses an outdated build", async () => {
    const server = refuseOutdatedDesktop();

    const isDesktopOutdated = await Effect.runPromise(
      Effect.gen(function* () {
        yield* Effect.exit(push(command()));

        const atomRegistry = yield* AtomRegistry.AtomRegistry;

        return atomRegistry.get(isDesktopOutdatedAtom);
      }).pipe(
        Effect.provide(
          CommandOutbox.layer.pipe(
            Layer.provideMerge(
              AppRpcClient.layer.pipe(Layer.provide(server.layer))
            ),
            Layer.provideMerge(
              Layer.mergeAll(Reactivity.layer, AtomRegistry.layer)
            )
          )
        )
      )
    );

    expect(server.requests).toHaveLength(1);
    expect(isDesktopOutdated).toBe(true);
  });
});
