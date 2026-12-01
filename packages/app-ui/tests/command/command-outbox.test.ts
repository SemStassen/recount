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
import type { SyncCommand } from "@recount/domain/command";
import { ProjectNotFoundError } from "@recount/domain/project";
import {
  ActivityId,
  IdempotencyConflictError,
  IdempotencyKey,
  ProjectId,
  WorkspaceBusyError,
  WorkspaceId,
  generateUuid,
} from "@recount/kernel";
import { outdatedDesktopStatus } from "@recount/protocol/rpc/desktop-version";
import {
  AppliedPushOutcome,
  RejectedPushOutcome,
  UnknownRejection,
} from "@recount/protocol/rpc/sync";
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
import { isDesktopOutdatedAtom } from "../../src/runtime/is-desktop-outdated-atom.ts";
import { protocolHttpLayer } from "../../src/runtime/protocol-http-layer.ts";
import {
  answerEveryRequest,
  exitWhileTimePasses,
  fakeCommandRpcClient,
} from "../harness/rpc-client.ts";
import type { SyncPushHandler } from "../harness/rpc-client.ts";

const workspaceId = WorkspaceId.make(generateUuid());

const push = Effect.fnUntraced(function* (command: DeleteActivityCommand) {
  const commandClient = yield* CommandClient;

  return yield* commandClient.mutate(workspaceId, command);
});

const command = () =>
  DeleteActivityCommand.make({
    activityId: ActivityId.make(generateUuid()),
  });

const appliedVoid = (commands: ReadonlyArray<SyncCommand>) =>
  AppliedPushOutcome.make({
    results: commands.map((item) => ({ tag: item._tag, result: null })),
  });

const rejectedAt = (
  index: number,
  error: (typeof RejectedPushOutcome.Type)["error"]
) => RejectedPushOutcome.make({ index, error });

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
    Layer.provide(
      CommandRpcClient.layer.pipe(
        Layer.provide(protocolHttpLayer.pipe(Layer.provide(server.layer)))
      )
    ),
    Layer.provideMerge(Layer.mergeAll(Reactivity.layer, AtomRegistry.layer))
  );

const decodePushedIdempotencyKey = (body: string) =>
  Schema.decodeSync(
    Schema.fromJsonString(
      Schema.Struct({
        payload: Schema.Struct({
          idempotencyKey: IdempotencyKey,
        }),
      })
    )
  )(body).payload.idempotencyKey;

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

              return appliedVoid(commands);
            })
          )
          .mockImplementationOnce(({ commands }) =>
            Effect.sync(() => {
              sent.push("second");

              return appliedVoid(commands);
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

  it("sends the same push again with the same idempotencyKey after a push that hangs, before the next push", async () => {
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

          return appliedVoid(commands);
        })
      )
      .mockImplementationOnce(({ commands }) =>
        Effect.sync(() => {
          sent.push("second");

          return appliedVoid(commands);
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

        const [hung, resent] = handler.mock.calls.map(([payload]) => payload);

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

  it("answers each Command of a group with its decoded result, in one request", async () => {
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
      push: () =>
        Effect.succeed(
          AppliedPushOutcome.make({
            results: [
              {
                tag: "activity/CreateActivity",
                result: Schema.encodeSync(Schema.toCodecJson(Activity))(
                  activity
                ),
              },
              {
                tag: "client/CreateClient",
                result: Schema.encodeSync(Schema.toCodecJson(Client))(client),
              },
            ],
          })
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
    expect(syncPushClient.pushes.map(({ commands }) => commands)).toStrictEqual(
      [[createActivity, createClient]]
    );
  });

  it("fails a group with the rejection of the Command that stopped it", async () => {
    const deleteActivity = command();
    const deleteOtherActivity = command();

    const rejection = new ActivityNotFoundError({
      activityId: deleteOtherActivity.activityId,
    });

    const syncPushClient = fakeCommandRpcClient({
      push: () => Effect.succeed(rejectedAt(1, rejection)),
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
      push: ({ commands }) => Effect.succeed(appliedVoid(commands)),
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
      push: () =>
        Effect.succeed(
          rejectedAt(
            0,
            new ProjectNotFoundError({
              projectId: ProjectId.make(generateUuid()),
            })
          )
        ),
    });

    const exit = await Effect.runPromiseExit(
      push(deleteActivity).pipe(Effect.provide(outboxLayer(syncPushClient)))
    );

    expect(syncPushClient.pushes).toHaveLength(1);
    expect(Exit.findErrorOption(exit)).toStrictEqual(
      Option.some(new UnknownRejection({ tag: "project/ProjectNotFoundError" }))
    );
  });

  it("does not send a Command again after the server refuses an outdated build", async () => {
    const server = answerEveryRequest(outdatedDesktopStatus);

    const isDesktopOutdated = await Effect.runPromise(
      Effect.gen(function* () {
        yield* Effect.exit(push(command()));

        const atomRegistry = yield* AtomRegistry.AtomRegistry;

        return atomRegistry.get(isDesktopOutdatedAtom);
      }).pipe(Effect.provide(httpOutboxLayer(server)))
    );

    expect(server.requests).toHaveLength(1);
    expect(isDesktopOutdated).toBe(true);
  });

  it("sends the same idempotencyKey again after a gateway answers 502", async () => {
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

    const pushedKeys = await Promise.all(
      server.requests.map(async (request) =>
        decodePushedIdempotencyKey(await request.text())
      )
    );

    expect(Exit.isFailure(exit)).toBe(true);
    expect(pushedKeys).toHaveLength(4);
    expect(new Set(pushedKeys).size).toBe(1);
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

            return appliedVoid(commands);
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

  it("does not send a Command again after a non-transport RpcClientError, and refreshes the Workspace's data", async () => {
    const nonTransportError = new RpcClientError.RpcClientError({
      reason: new RpcClientError.RpcClientDefect({
        message: "Response decode failure",
        cause: new Error("decode"),
      }),
    });

    const commandRpcClient = fakeCommandRpcClient({
      push: () => Effect.fail(nonTransportError),
    });

    const { exit, refreshes } = await Effect.runPromise(
      countRefreshes(push(command())).pipe(
        Effect.provide(outboxLayer(commandRpcClient))
      )
    );

    expect(commandRpcClient.pushes).toHaveLength(1);
    expect(Exit.findErrorOption(exit)).toStrictEqual(
      Option.some(nonTransportError)
    );
    expect(refreshes).toBe(1);
  });

  it("does not send a Command again after IdempotencyConflictError", async () => {
    const commandRpcClient = fakeCommandRpcClient({
      push: ({ idempotencyKey }) =>
        Effect.fail(new IdempotencyConflictError({ idempotencyKey })),
    });

    const exit = await Effect.runPromiseExit(
      push(command()).pipe(Effect.provide(outboxLayer(commandRpcClient)))
    );

    expect(commandRpcClient.pushes).toHaveLength(1);
    expect(Option.getOrThrow(Exit.findErrorOption(exit))).toBeInstanceOf(
      IdempotencyConflictError
    );
  });

  it("retries WorkspaceBusyError with the same IdempotencyKey and succeeds once the lock frees", async () => {
    const sentKeys: Array<IdempotencyKey> = [];

    const syncPushClient = fakeCommandRpcClient({
      push: ({ idempotencyKey, commands }) => {
        sentKeys.push(idempotencyKey);

        if (sentKeys.length === 1) {
          return Effect.fail(new WorkspaceBusyError());
        }

        return Effect.succeed(appliedVoid(commands));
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

    expect(sentKeys).toHaveLength(2);
    expect(sentKeys[0]).toBe(sentKeys[1]);
  });

  it.each([
    [
      "an out-of-range rejected index",
      fakeCommandRpcClient({
        push: () =>
          Effect.succeed(
            rejectedAt(
              5,
              new ActivityNotFoundError({
                activityId: ActivityId.make(generateUuid()),
              })
            )
          ),
      }),
    ],
    [
      "a different result count",
      fakeCommandRpcClient({
        push: () => Effect.succeed(AppliedPushOutcome.make({ results: [] })),
      }),
    ],
    [
      "another Command's tag",
      fakeCommandRpcClient({
        push: () =>
          Effect.succeed(
            AppliedPushOutcome.make({
              results: [{ tag: "client/DeleteClient", result: null }],
            })
          ),
      }),
    ],
  ])(
    "dies without sending again when the response answers with %s",
    async (_, commandRpcClient) => {
      const exit = await Effect.runPromiseExit(
        push(command()).pipe(Effect.provide(outboxLayer(commandRpcClient)))
      );

      expect(Exit.hasDies(exit)).toBe(true);
      expect(commandRpcClient.pushes).toHaveLength(1);
    }
  );
});
