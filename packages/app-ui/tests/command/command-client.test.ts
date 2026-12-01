import { DeleteActivityCommand } from "@recount/domain/activity";
import { DisconnectIntegrationCommand } from "@recount/domain/integration";
import {
  ActivityId,
  generateUuid,
  IdempotencyKey,
  IntegrationId,
  WorkspaceBusyError,
  WorkspaceId,
} from "@recount/kernel";
import { AppliedPushOutcome } from "@recount/protocol/rpc/sync";
import { workspaceIdHeader } from "@recount/protocol/workspace";
import { Effect, Exit, Fiber, Layer, Option, Schema } from "effect";
import { AtomRegistry, Reactivity } from "effect/reactivity";
import { TestClock } from "effect/testing";
import { describe, expect, it } from "vite-plus/test";

import { workspaceReactivityKeys } from "../../src/atoms/reactivity-keys.ts";
import { CommandClient } from "../../src/command/command-client.ts";
import type { WorkspaceMutation } from "../../src/command/command-client.ts";
import { CommandOutbox } from "../../src/command/command-outbox.ts";
import { CommandRpcClient } from "../../src/command/command-rpc-client.ts";
import { isDesktopOutdatedAtom } from "../../src/runtime/is-desktop-outdated-atom.ts";
import { protocolHttpLayer } from "../../src/runtime/protocol-http-layer.ts";
import {
  answerEveryRequest,
  exitWhileTimePasses,
  fakeCommandRpcClient,
} from "../harness/rpc-client.ts";

const workspaceId = WorkspaceId.make(generateUuid());

const disconnect = () =>
  DisconnectIntegrationCommand.make({
    integrationId: IntegrationId.make(generateUuid()),
  });

const busyOnce = () => {
  let attempts = 0;

  return fakeCommandRpcClient({
    serverOnlyCommands: {
      "integration/DisconnectIntegration": () => {
        attempts += 1;

        if (attempts === 1) {
          return Effect.fail(new WorkspaceBusyError());
        }

        return Effect.void;
      },
    },
  });
};

const clientLayer = (
  commandRpcClient: ReturnType<typeof fakeCommandRpcClient>
) =>
  CommandClient.layer.pipe(
    Layer.provide(CommandOutbox.layer),
    Layer.provideMerge(
      Layer.mergeAll(
        commandRpcClient.layer,
        Reactivity.layer,
        AtomRegistry.layer,
        TestClock.layer()
      )
    )
  );

const mutateWhileTimePasses = Effect.fnUntraced(function* (
  mutation: DisconnectIntegrationCommand
) {
  const commandClient = yield* CommandClient;

  const fiber = yield* Effect.forkChild(
    Effect.exit(commandClient.mutate(workspaceId, mutation))
  );

  yield* Effect.yieldNow;
  yield* TestClock.adjust("5 minutes");

  return yield* Fiber.join(fiber);
});

const decodeSentIdempotencyKey = (body: string) =>
  Schema.decodeSync(
    Schema.fromJsonString(
      Schema.Struct({
        payload: Schema.Struct({ idempotencyKey: IdempotencyKey }),
      })
    )
  )(body).payload.idempotencyKey;

async function deliverThroughHttp(
  mutation: WorkspaceMutation,
  server: ReturnType<typeof answerEveryRequest>
) {
  const exit = await Effect.runPromise(
    Effect.gen(function* () {
      const commandClient = yield* CommandClient;

      return yield* exitWhileTimePasses(
        commandClient.mutate(workspaceId, mutation)
      );
    }).pipe(
      Effect.provide(
        CommandClient.layer.pipe(
          Layer.provide(CommandOutbox.layer),
          Layer.provide(
            CommandRpcClient.layer.pipe(
              Layer.provide(protocolHttpLayer.pipe(Layer.provide(server.layer)))
            )
          ),
          Layer.provideMerge(
            Layer.mergeAll(
              Reactivity.layer,
              AtomRegistry.layer,
              TestClock.layer()
            )
          )
        )
      )
    )
  );

  const sentKeys = await Promise.all(
    server.requests.map(async (request) =>
      decodeSentIdempotencyKey(await request.text())
    )
  );

  return { exit, sentKeys };
}

describe(CommandClient, () => {
  it("sends a Server-only Command again in the same envelope while its Workspace is busy, then succeeds", async () => {
    const commandRpcClient = busyOnce();

    const exit = await Effect.runPromise(
      mutateWhileTimePasses(disconnect()).pipe(
        Effect.provide(clientLayer(commandRpcClient))
      )
    );

    const [first, retry] = commandRpcClient.serverOnlyCommandCalls;

    expect(Exit.isSuccess(exit)).toBe(true);
    expect(commandRpcClient.serverOnlyCommandCalls).toHaveLength(2);
    expect(retry?.envelope).toStrictEqual(first?.envelope);
    expect(
      commandRpcClient.serverOnlyCommandCalls.map(({ headers }) => headers)
    ).toStrictEqual([
      { [workspaceIdHeader]: workspaceId },
      { [workspaceIdHeader]: workspaceId },
    ]);
  });

  it("sends a Server-only Command again in the same envelope after a gateway answers 502", async () => {
    const server = answerEveryRequest(
      502,
      "<html><body><h1>Bad Gateway</h1></body></html>"
    );

    const { exit, sentKeys } = await deliverThroughHttp(disconnect(), server);

    expect(Exit.isFailure(exit)).toBe(true);
    expect(sentKeys).toHaveLength(4);
    expect(new Set(sentKeys).size).toBe(1);
  });

  it.each([
    ["empty response for a Server-only Command", "", disconnect()],
    [
      "response without a terminal frame for a Sync push",
      '{"_tag":"Pong"}\n',
      DeleteActivityCommand.make({
        activityId: ActivityId.make(generateUuid()),
      }),
    ],
  ])(
    "retries an HTTP 200 %s with the original key",
    async (_, body, mutation) => {
      const { exit, sentKeys } = await deliverThroughHttp(
        mutation,
        answerEveryRequest(200, body)
      );

      expect(Exit.isFailure(exit)).toBe(true);
      expect(sentKeys).toHaveLength(4);
      expect(new Set(sentKeys).size).toBe(1);
    }
  );

  it("does not send a Server-only Command again once the server refused this desktop build", async () => {
    const commandRpcClient = busyOnce();

    const exit = await Effect.runPromise(
      Effect.gen(function* () {
        const atomRegistry = yield* AtomRegistry.AtomRegistry;
        atomRegistry.set(isDesktopOutdatedAtom, true);

        return yield* mutateWhileTimePasses(disconnect());
      }).pipe(Effect.provide(clientLayer(commandRpcClient)))
    );

    expect(Exit.findErrorOption(exit)).toStrictEqual(
      Option.some(new WorkspaceBusyError())
    );
    expect(commandRpcClient.serverOnlyCommandCalls).toHaveLength(1);
  });

  it("refreshes the Workspace's data after a Server-only Command", async () => {
    const commandRpcClient = fakeCommandRpcClient({
      serverOnlyCommands: {
        "integration/DisconnectIntegration": () => Effect.void,
      },
    });

    const refreshes = await Effect.runPromise(
      Effect.gen(function* () {
        const reactivity = yield* Reactivity.Reactivity;
        const commandClient = yield* CommandClient;

        let count = 0;

        const unregister = reactivity.registerUnsafe(
          workspaceReactivityKeys("projects")(workspaceId),
          () => {
            count += 1;
          }
        );

        yield* commandClient.mutate(workspaceId, disconnect());

        unregister();

        return count;
      }).pipe(Effect.provide(clientLayer(commandRpcClient)))
    );

    expect(refreshes).toBe(1);
  });

  it("sends a Sync Command through the outbox, not as a Server-only Command", async () => {
    const commandRpcClient = fakeCommandRpcClient({
      push: ({ commands }) =>
        Effect.succeed(
          AppliedPushOutcome.make({
            results: commands.map((command) => ({
              tag: command._tag,
              result: null,
            })),
          })
        ),
    });

    const deleteActivity = DeleteActivityCommand.make({
      activityId: ActivityId.make(generateUuid()),
    });

    await Effect.runPromise(
      Effect.gen(function* () {
        const commandClient = yield* CommandClient;

        yield* commandClient.mutate(workspaceId, deleteActivity);
      }).pipe(Effect.provide(clientLayer(commandRpcClient)))
    );

    expect(commandRpcClient.pushes).toHaveLength(1);
    expect(commandRpcClient.serverOnlyCommandCalls).toHaveLength(0);
  });
});
