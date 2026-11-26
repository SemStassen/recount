import { DeleteActivityCommand } from "@recount/domain/activity";
import { DisconnectIntegrationCommand } from "@recount/domain/integration";
import {
  ActivityId,
  CommandId,
  IntegrationId,
  WorkspaceBusyError,
  WorkspaceId,
  generateUuid,
} from "@recount/kernel";
import { makeAppliedOutcome } from "@recount/protocol/rpc/sync";
import { workspaceIdHeader } from "@recount/protocol/workspace";
import { Effect, Exit, Fiber, Layer, Option, Schema } from "effect";
import { HttpApiError } from "effect/http-api";
import { AtomRegistry, Reactivity } from "effect/reactivity";
import { TestClock } from "effect/testing";
import { describe, expect, it, vi } from "vite-plus/test";

import { workspaceReactivityKeys } from "../../src/atoms/reactivity-keys.ts";
import { CommandClient } from "../../src/command/command-client.ts";
import { CommandOutbox } from "../../src/command/command-outbox.ts";
import { CommandRpcClient } from "../../src/command/command-rpc-client.ts";
import { isDesktopOutdatedAtom } from "../../src/runtime/is-desktop-outdated-atom.ts";
import {
  answerEveryRequest,
  exitWhileTimePasses,
  fakeCommandRpcClient,
} from "../harness/app-rpc-client.ts";

vi.mock(import("../../src/env.ts"), () => ({
  env: {
    VITE_BACKEND_URL: "http://localhost:3001",
    VITE_POSTHOG_KEY: "test-key",
    VITE_POSTHOG_HOST: "https://us.i.posthog.com",
  },
}));

const workspaceId = WorkspaceId.make(generateUuid());

const disconnect = () =>
  DisconnectIntegrationCommand.make({
    integrationId: IntegrationId.make(generateUuid()),
  });

const failOnce = (
  error: WorkspaceBusyError | HttpApiError.InternalServerError
) => {
  let attempts = 0;

  return fakeCommandRpcClient({
    actions: {
      "integration/DisconnectIntegration": () => {
        attempts += 1;

        if (attempts === 1) {
          return Effect.fail(error);
        }

        return Effect.void;
      },
    },
  });
};

const busyOnce = () => failOnce(new WorkspaceBusyError());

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

// An Action RPC carries the envelope as its payload.
const decodeSentCommandId = (body: string) =>
  Schema.decodeSync(
    Schema.fromJsonString(
      Schema.Struct({ payload: Schema.Struct({ commandId: CommandId }) })
    )
  )(body).payload.commandId;

describe(CommandClient, () => {
  it("sends an Action again while its Workspace is busy, then succeeds", async () => {
    const commandRpcClient = busyOnce();

    const exit = await Effect.runPromise(
      mutateWhileTimePasses(disconnect()).pipe(
        Effect.provide(clientLayer(commandRpcClient))
      )
    );

    expect(Exit.isSuccess(exit)).toBe(true);
    expect(
      commandRpcClient.actionCalls.map(({ headers }) => headers)
    ).toStrictEqual([
      { [workspaceIdHeader]: workspaceId },
      { [workspaceIdHeader]: workspaceId },
    ]);
  });

  it("sends an Action again in the same envelope when its outcome is unknown", async () => {
    const commandRpcClient = failOnce(new HttpApiError.InternalServerError());

    const exit = await Effect.runPromise(
      mutateWhileTimePasses(disconnect()).pipe(
        Effect.provide(clientLayer(commandRpcClient))
      )
    );

    const [first, retry] = commandRpcClient.actionCalls;

    expect(Exit.isSuccess(exit)).toBe(true);
    expect(commandRpcClient.actionCalls).toHaveLength(2);
    expect(retry?.envelope).toStrictEqual(first?.envelope);
  });

  it("sends an Action again in the same envelope after a request that hangs", async () => {
    let attempts = 0;

    const commandRpcClient = fakeCommandRpcClient({
      actions: {
        "integration/DisconnectIntegration": () => {
          attempts += 1;

          if (attempts === 1) {
            return Effect.never;
          }

          return Effect.void;
        },
      },
    });

    const exit = await Effect.runPromise(
      mutateWhileTimePasses(disconnect()).pipe(
        Effect.provide(clientLayer(commandRpcClient))
      )
    );

    const [hung, retry] = commandRpcClient.actionCalls;

    expect(Exit.isSuccess(exit)).toBe(true);
    expect(commandRpcClient.actionCalls).toHaveLength(2);
    expect(retry?.envelope).toStrictEqual(hung?.envelope);
  });

  it("sends an Action again in the same envelope after a gateway answers 502", async () => {
    const server = answerEveryRequest(
      502,
      "<html><body><h1>Bad Gateway</h1></body></html>"
    );

    const exit = await Effect.runPromise(
      Effect.gen(function* () {
        const commandClient = yield* CommandClient;

        return yield* exitWhileTimePasses(
          commandClient.mutate(workspaceId, disconnect())
        );
      }).pipe(
        Effect.provide(
          CommandClient.layer.pipe(
            Layer.provide(CommandOutbox.layer),
            Layer.provide(
              CommandRpcClient.layer.pipe(Layer.provide(server.layer))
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

    const sentCommandIds = await Promise.all(
      server.requests.map(async (request) =>
        decodeSentCommandId(await request.text())
      )
    );

    expect(Exit.isFailure(exit)).toBe(true);
    expect(sentCommandIds).toHaveLength(4);
    expect(new Set(sentCommandIds).size).toBe(1);
  });

  it("does not send an Action again once the server refused this desktop build", async () => {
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
    expect(commandRpcClient.actionCalls).toHaveLength(1);
  });

  it("refreshes the Workspace's data after an Action", async () => {
    const commandRpcClient = fakeCommandRpcClient({
      actions: { "integration/DisconnectIntegration": () => Effect.void },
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

  it("sends a Sync Command through the outbox, not as an Action", async () => {
    const commandRpcClient = fakeCommandRpcClient({
      push: ({ commands }) =>
        Effect.succeed(
          commands.map(({ commandId }) =>
            makeAppliedOutcome("activity/DeleteActivity", commandId, undefined)
          )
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
    expect(commandRpcClient.actionCalls).toHaveLength(0);
  });
});
