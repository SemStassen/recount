import {
  Activity,
  ActivityName,
  ActivityNotFoundError,
  CreateActivityCommand,
  DeleteActivityCommand,
} from "@recount/domain/activity";
import {
  Client,
  ClientName,
  CreateClientCommand,
} from "@recount/domain/client";
import { ProjectNotFoundError } from "@recount/domain/project";
import {
  ActivityId,
  CommandConflictError,
  CommandId,
  ProjectId,
  WorkspaceBusyError,
  WorkspaceId,
  generateUuid,
} from "@recount/kernel";
import { outdatedDesktopStatus } from "@recount/protocol/rpc/desktop-version";
import {
  makeAppliedOutcome,
  NotAppliedOutcome,
  RejectedOutcome,
  UnknownRejection,
} from "@recount/protocol/rpc/sync";
import type { CommandOutcome } from "@recount/protocol/rpc/sync";
import { workspaceIdHeader } from "@recount/protocol/workspace";
import { Effect, Exit, Fiber, Latch, Layer, Option, Schema } from "effect";
import { Headers } from "effect/http";
import { HttpApiError } from "effect/http-api";
import { AtomRegistry, Reactivity } from "effect/reactivity";
import { RpcClientError } from "effect/rpc";
import { TestClock } from "effect/testing";
import { describe, expect, expectTypeOf, it, vi } from "vite-plus/test";

import { workspaceReactivityKeys } from "../../src/atoms/reactivity-keys.ts";
import { CommandClient } from "../../src/command/command-client.ts";
import { CommandOutbox } from "../../src/command/command-outbox.ts";
import { CommandRpcClient } from "../../src/command/command-rpc-client.ts";
import { failureMessage } from "../../src/lib/failure-message.ts";
import { isDesktopOutdatedAtom } from "../../src/runtime/is-desktop-outdated-atom.ts";
import {
  answerEveryRequest,
  exitWhileTimePasses,
  fakeCommandRpcClient,
} from "../harness/app-rpc-client.ts";
import type { SyncPushHandler } from "../harness/app-rpc-client.ts";

vi.mock(import("../../src/env.ts"), () => ({
  env: {
    VITE_BACKEND_URL: "http://localhost:3001",
    VITE_POSTHOG_KEY: "test-key",
    VITE_POSTHOG_HOST: "https://us.i.posthog.com",
  },
}));

const workspaceId = WorkspaceId.make(generateUuid());

// Through the entry, which refreshes the Workspace's data after each push.
const push = Effect.fnUntraced(function* (command: DeleteActivityCommand) {
  const commandClient = yield* CommandClient;

  return yield* commandClient.mutate(workspaceId, command);
});

const command = () =>
  DeleteActivityCommand.make({
    activityId: ActivityId.make(generateUuid()),
  });

// The Commands these tests push delete an Activity, which applies with no result.
const applied = ({ commandId }: { readonly commandId: CommandId }) =>
  makeAppliedOutcome("activity/DeleteActivity", commandId, undefined);

const rejectedWith =
  (error: Extract<CommandOutcome, { _tag: "Rejected" }>["error"]) =>
  ({ commandId }: { readonly commandId: CommandId }) =>
    RejectedOutcome.make({ commandId, error });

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

const outboxLayer = (
  commandRpcClient: ReturnType<typeof fakeCommandRpcClient>
) =>
  CommandClient.layer.pipe(
    Layer.provideMerge(CommandOutbox.layer),
    Layer.provideMerge(
      Layer.mergeAll(
        commandRpcClient.layer,
        Reactivity.layer,
        AtomRegistry.layer
      )
    )
  );

const httpOutboxLayer = (server: ReturnType<typeof answerEveryRequest>) =>
  CommandClient.layer.pipe(
    Layer.provide(CommandOutbox.layer),
    Layer.provide(CommandRpcClient.layer.pipe(Layer.provide(server.layer))),
    Layer.provideMerge(Layer.mergeAll(Reactivity.layer, AtomRegistry.layer))
  );

const decodePushedCommandIds = (body: string) =>
  Schema.decodeSync(
    Schema.fromJsonString(
      Schema.Struct({
        payload: Schema.Struct({
          commands: Schema.Array(Schema.Struct({ commandId: CommandId })),
        }),
      })
    )
  )(body).payload.commands.map(({ commandId }) => commandId);

describe(CommandOutbox, () => {
  it("sends a Command only after the Command before it has an outcome", async () => {
    const sent: Array<string> = [];

    await Effect.runPromise(
      Effect.gen(function* () {
        const releaseFirst = yield* Latch.make();

        const handler = vi
          .fn<SyncPushHandler>()
          .mockImplementationOnce(({ commands }) =>
            Effect.gen(function* () {
              sent.push("first");
              yield* releaseFirst.await;

              return commands.map(applied);
            })
          )
          .mockImplementationOnce(({ commands }) =>
            Effect.sync(() => {
              sent.push("second");

              return commands.map(applied);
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
        }).pipe(
          Effect.provide(outboxLayer(fakeCommandRpcClient({ push: handler })))
        );
      })
    );
  });

  it("sends the same Command again after a push that hangs, before the next Command", async () => {
    const sent: Array<string> = [];

    const handler = vi
      .fn<SyncPushHandler>()
      .mockReturnValueOnce(
        Effect.gen(function* () {
          sent.push("first");

          return yield* Effect.never;
        })
      )
      .mockImplementationOnce(({ commands }) =>
        Effect.sync(() => {
          sent.push("first again");

          return commands.map(applied);
        })
      )
      .mockImplementationOnce(({ commands }) =>
        Effect.sync(() => {
          sent.push("second");

          return commands.map(applied);
        })
      );

    await Effect.runPromise(
      Effect.gen(function* () {
        const firstPush = yield* Effect.forkChild(push(command()));

        const secondPush = yield* Effect.forkChild(push(command()));

        yield* Effect.yieldNow;
        yield* TestClock.adjust("12 seconds");

        yield* Fiber.join(firstPush);
        yield* Fiber.join(secondPush);

        expect(sent).toStrictEqual(["first", "first again", "second"]);

        const [hung, resent] = handler.mock.calls.map(
          ([{ commands }]) => commands
        );

        expect(resent).toStrictEqual(hung);
      }).pipe(
        Effect.provide(
          Layer.merge(
            outboxLayer(fakeCommandRpcClient({ push: handler })),
            TestClock.layer()
          )
        )
      )
    );
  });

  it("does not send a rejected Command again", async () => {
    const deleteActivity = command();

    const rejection = new ActivityNotFoundError({
      activityId: deleteActivity.activityId,
    });

    const syncPushClient = fakeCommandRpcClient({
      push: ({ commands }) =>
        Effect.succeed(commands.map(rejectedWith(rejection))),
    });

    const { exit, refreshes } = await Effect.runPromise(
      countRefreshes(push(deleteActivity)).pipe(
        Effect.provide(outboxLayer(syncPushClient))
      )
    );

    expect(Exit.findErrorOption(exit)).toStrictEqual(Option.some(rejection));
    expect(syncPushClient.pushes).toHaveLength(1);
    expect(refreshes).toBe(1);
  });

  it("answers each Command of a group with its result, in one request", async () => {
    const createActivity = CreateActivityCommand.make({
      name: ActivityName.make("Design"),
    });

    const createClient = CreateClientCommand.make({
      name: ClientName.make("Acme"),
    });

    const activity = Activity.make({
      id: createActivity.activityId,
      name: createActivity.name,
    });

    const client = Client.make({
      id: createClient.clientId,
      name: createClient.name,
    });

    const syncPushClient = fakeCommandRpcClient({
      push: ({ commands }) =>
        Effect.succeed(
          commands.map(({ commandId }, index) =>
            index === 0
              ? makeAppliedOutcome(
                  "activity/CreateActivity",
                  commandId,
                  activity
                )
              : makeAppliedOutcome("client/CreateClient", commandId, client)
          )
        ),
    });

    const results = await Effect.runPromise(
      Effect.gen(function* () {
        const commandClient = yield* CommandClient;

        return yield* commandClient.mutate(workspaceId, [
          createActivity,
          createClient,
        ]);
      }).pipe(Effect.provide(outboxLayer(syncPushClient)))
    );

    expectTypeOf(results).toEqualTypeOf<readonly [Activity, Client]>();
    expect(results).toStrictEqual([activity, client]);
    expect(
      syncPushClient.pushes.map(({ commands }) =>
        commands.map((envelope) => envelope.command)
      )
    ).toStrictEqual([[createActivity, createClient]]);
  });

  it("fails a group with the rejection of the Command that stopped it", async () => {
    const deleteActivity = command();
    const deleteOtherActivity = command();

    const rejection = new ActivityNotFoundError({
      activityId: deleteOtherActivity.activityId,
    });

    const syncPushClient = fakeCommandRpcClient({
      push: ({ commands }) =>
        Effect.succeed(
          commands.map(({ commandId }, index) =>
            index === 0
              ? NotAppliedOutcome.make({ commandId })
              : RejectedOutcome.make({
                  commandId,
                  error: rejection,
                })
          )
        ),
    });

    const { exit, refreshes } = await Effect.runPromise(
      countRefreshes(
        Effect.gen(function* () {
          const commandClient = yield* CommandClient;

          return yield* commandClient.mutate(workspaceId, [
            deleteActivity,
            deleteOtherActivity,
          ]);
        })
      ).pipe(Effect.provide(outboxLayer(syncPushClient)))
    );

    expect(Exit.findErrorOption(exit)).toStrictEqual(Option.some(rejection));
    expect(syncPushClient.pushes).toHaveLength(1);
    expect(refreshes).toBe(1);
  });

  it("refreshes the Workspace's data after an applied push", async () => {
    const syncPushClient = fakeCommandRpcClient({
      push: ({ commands }) => Effect.succeed(commands.map(applied)),
    });

    const { exit, refreshes } = await Effect.runPromise(
      countRefreshes(push(command())).pipe(
        Effect.provide(outboxLayer(syncPushClient))
      )
    );

    expect(Exit.isSuccess(exit)).toBe(true);
    expect(refreshes).toBe(1);
  });

  it("refreshes the Workspace's data when a push's outcome stays unknown", async () => {
    const syncPushClient = fakeCommandRpcClient({
      push: () => Effect.fail(new HttpApiError.InternalServerError()),
    });

    const { exit, refreshes } = await Effect.runPromise(
      Effect.gen(function* () {
        const counted = yield* Effect.forkChild(
          countRefreshes(push(command()))
        );

        yield* TestClock.adjust("1 minute");

        return yield* Fiber.join(counted);
      }).pipe(
        Effect.provide(
          Layer.merge(outboxLayer(syncPushClient), TestClock.layer())
        )
      )
    );

    expect(Exit.isFailure(exit)).toBe(true);
    expect(syncPushClient.pushes).toHaveLength(4);
    expect(refreshes).toBe(1);
  });

  it("surfaces UnknownRejection when a newer server rejects a Command with an error tag the client only knew on other Commands", async () => {
    const deleteActivity = command();

    const syncPushClient = fakeCommandRpcClient({
      push: ({ commands }) =>
        Effect.succeed(
          commands.map(
            rejectedWith(
              new ProjectNotFoundError({
                projectId: ProjectId.make(generateUuid()),
              })
            )
          )
        ),
    });

    const exit = await Effect.runPromiseExit(
      push(deleteActivity).pipe(Effect.provide(outboxLayer(syncPushClient)))
    );

    expect(Exit.findErrorOption(exit)).toStrictEqual(
      Option.some(new UnknownRejection({ tag: "project/ProjectNotFoundError" }))
    );
  });

  it("does not send a Command again after the server refuses an outdated build", async () => {
    const server = answerEveryRequest(outdatedDesktopStatus);

    const { exit, isDesktopOutdated } = await Effect.runPromise(
      Effect.gen(function* () {
        const pushExit = yield* Effect.exit(push(command()));

        const atomRegistry = yield* AtomRegistry.AtomRegistry;

        return {
          exit: pushExit,
          isDesktopOutdated: atomRegistry.get(isDesktopOutdatedAtom),
        };
      }).pipe(Effect.provide(httpOutboxLayer(server)))
    );

    expect(server.requests).toHaveLength(1);
    expect(isDesktopOutdated).toBe(true);
    expect(
      Exit.match(exit, { onSuccess: () => "", onFailure: failureMessage })
    ).toContain("newer version");
  });

  it("sends the same Command again after a gateway answers 502", async () => {
    const server = answerEveryRequest(
      502,
      "<html><body><h1>Bad Gateway</h1></body></html>"
    );

    const deleteActivity = command();

    const exit = await Effect.runPromise(
      exitWhileTimePasses(push(deleteActivity)).pipe(
        Effect.provide(Layer.merge(httpOutboxLayer(server), TestClock.layer()))
      )
    );

    const pushedCommandIds = await Promise.all(
      server.requests.map(async (request) =>
        decodePushedCommandIds(await request.text())
      )
    );

    expect(Exit.isFailure(exit)).toBe(true);
    expect(pushedCommandIds).toHaveLength(4);
    expect(new Set(pushedCommandIds.flat()).size).toBe(1);
  });

  it("lets another Workspace push while a push in the first Workspace is waiting", async () => {
    const otherWorkspaceId = WorkspaceId.make(generateUuid());
    const completed: Array<WorkspaceId> = [];

    await Effect.runPromise(
      Effect.gen(function* () {
        const enteredFirst = yield* Latch.make();
        const releaseFirst = yield* Latch.make();

        const syncPushClient = fakeCommandRpcClient({
          push: Effect.fnUntraced(function* ({ commands }, options) {
            const headers = Headers.fromInput(options.headers);
            const headerWorkspaceId = headers[workspaceIdHeader];

            if (headerWorkspaceId === workspaceId) {
              yield* enteredFirst.open;
              yield* releaseFirst.await;
              completed.push(workspaceId);
            } else {
              completed.push(otherWorkspaceId);
            }

            return commands.map(applied);
          }),
        });

        yield* Effect.gen(function* () {
          const commandOutbox = yield* CommandOutbox;

          const firstFiber = yield* Effect.forkChild(
            commandOutbox.push(workspaceId, [command()])
          );

          yield* enteredFirst.await;

          yield* commandOutbox.push(otherWorkspaceId, [command()]);
          expect(completed).toStrictEqual([otherWorkspaceId]);

          yield* releaseFirst.open;
          yield* Fiber.join(firstFiber);
          expect(completed).toStrictEqual([otherWorkspaceId, workspaceId]);
        }).pipe(Effect.provide(outboxLayer(syncPushClient)));
      })
    );
  });

  it("does not retry a non-transport RpcClientError, UnknownRejection, or CommandConflictError", async () => {
    const nonTransportError = new RpcClientError.RpcClientError({
      reason: new RpcClientError.RpcClientDefect({
        message: "Response decode failure",
        cause: new Error("decode"),
      }),
    });

    const decodeFailureClient = fakeCommandRpcClient({
      push: () => Effect.fail(nonTransportError),
    });

    const { exit: decodeExit, refreshes: decodeRefreshes } =
      await Effect.runPromise(
        countRefreshes(push(command())).pipe(
          Effect.provide(outboxLayer(decodeFailureClient))
        )
      );

    expect(decodeFailureClient.pushes).toHaveLength(1);
    expect(Exit.isFailure(decodeExit)).toBe(true);
    expect(decodeRefreshes).toBe(1);

    const unknownRejection = new UnknownRejection({
      tag: "activity/FutureActivityError",
    });

    const unknownClient = fakeCommandRpcClient({
      push: ({ commands }) =>
        Effect.succeed(
          commands.map(({ commandId }) =>
            RejectedOutcome.make({
              commandId,
              error: unknownRejection,
            })
          )
        ),
    });

    const unknownExit = await Effect.runPromiseExit(
      push(command()).pipe(Effect.provide(outboxLayer(unknownClient)))
    );

    expect(unknownClient.pushes).toHaveLength(1);
    expect(Exit.findErrorOption(unknownExit)).toStrictEqual(
      Option.some(unknownRejection)
    );
    expect(
      Exit.match(unknownExit, {
        onSuccess: () => "",
        onFailure: failureMessage,
      })
    ).toContain("newer version");

    const conflictClient = fakeCommandRpcClient({
      push: ({ commands }) =>
        Effect.succeed(
          commands.map(({ commandId }) =>
            RejectedOutcome.make({
              commandId,
              error: new CommandConflictError({ commandId }),
            })
          )
        ),
    });

    const conflictExit = await Effect.runPromiseExit(
      push(command()).pipe(Effect.provide(outboxLayer(conflictClient)))
    );

    expect(conflictClient.pushes).toHaveLength(1);
    expect(
      Option.getOrThrow(Exit.findErrorOption(conflictExit))
    ).toBeInstanceOf(CommandConflictError);
    expect(
      Exit.match(conflictExit, {
        onSuccess: () => "",
        onFailure: failureMessage,
      })
    ).toContain("having trouble");
  });

  it("retries WorkspaceBusyError with the same CommandId and succeeds once the lock frees", async () => {
    const sentCommandIds: Array<CommandId> = [];

    const syncPushClient = fakeCommandRpcClient({
      push: ({ commands }) => {
        sentCommandIds.push(...commands.map(({ commandId }) => commandId));

        if (sentCommandIds.length === 1) {
          return Effect.fail(new WorkspaceBusyError());
        }

        return Effect.succeed(commands.map(applied));
      },
    });

    await Effect.runPromise(
      Effect.gen(function* () {
        const fiber = yield* Effect.forkChild(push(command()));

        yield* Effect.yieldNow;
        yield* TestClock.adjust("5 seconds");
        yield* Fiber.join(fiber);
      }).pipe(Effect.provide([outboxLayer(syncPushClient), TestClock.layer()]))
    );

    expect(sentCommandIds).toHaveLength(2);
    expect(sentCommandIds[0]).toBe(sentCommandIds[1]);
  });

  it("fails a group with CommandConflictError when a later Command of the group conflicts", async () => {
    const syncPushClient = fakeCommandRpcClient({
      push: ({ commands }) =>
        Effect.succeed(
          commands.map(({ commandId }, index) =>
            index === 0
              ? NotAppliedOutcome.make({ commandId })
              : RejectedOutcome.make({
                  commandId,
                  error: new CommandConflictError({ commandId }),
                })
          )
        ),
    });

    const exit = await Effect.runPromiseExit(
      CommandOutbox.pipe(
        Effect.flatMap((outbox) =>
          outbox.push(workspaceId, [command(), command()])
        ),
        Effect.provide(outboxLayer(syncPushClient))
      )
    );

    expect(Option.getOrThrow(Exit.findErrorOption(exit))).toBeInstanceOf(
      CommandConflictError
    );
  });

  it.each([
    [
      "another commandId",
      fakeCommandRpcClient({
        push: ({ commands }) =>
          Effect.succeed(
            commands.map(() =>
              applied({ commandId: CommandId.make(generateUuid()) })
            )
          ),
      }),
    ],
    [
      "another Command's tag",
      fakeCommandRpcClient({
        push: ({ commands }) =>
          Effect.succeed(
            commands.map(({ commandId }) =>
              makeAppliedOutcome("client/DeleteClient", commandId, undefined)
            )
          ),
      }),
    ],
  ])(
    "dies without sending again when the response answers under %s",
    async (_answer, commandRpcClient) => {
      const exit = await Effect.runPromiseExit(
        push(command()).pipe(Effect.provide(outboxLayer(commandRpcClient)))
      );

      expect(Exit.hasDies(exit)).toBe(true);
      expect(commandRpcClient.pushes).toHaveLength(1);
    }
  );
});
