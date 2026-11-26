import { DeleteActivityCommand } from "@recount/domain/activity";
import { DisconnectIntegrationCommand } from "@recount/domain/integration";
import {
  ActivityId,
  IntegrationId,
  WorkspaceBusyError,
  WorkspaceId,
  generateUuid,
} from "@recount/kernel";
import { makeAppliedOutcome } from "@recount/protocol/rpc/sync";
import { workspaceIdHeader } from "@recount/protocol/workspace";
import { Effect, Exit, Fiber, Layer, Option } from "effect";
import { HttpApiError } from "effect/http-api";
import { AtomRegistry, Reactivity } from "effect/reactivity";
import { TestClock } from "effect/testing";
import { describe, expect, it, vi } from "vite-plus/test";

import { workspaceReactivityKeys } from "../../src/atoms/reactivity-keys.ts";
import { isDesktopOutdatedAtom } from "../../src/runtime/is-desktop-outdated-atom.ts";
import { CommandOutbox } from "../../src/sync/command-outbox.ts";
import { WorkspaceCommands } from "../../src/sync/workspace-commands.ts";
import {
  fakeActionCommandClient,
  fakeSyncPushClient,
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

  return fakeActionCommandClient({
    "integration/DisconnectIntegration": () => {
      attempts += 1;

      if (attempts === 1) {
        return Effect.fail(error);
      }

      return Effect.void;
    },
  });
};

const busyOnce = () => failOnce(new WorkspaceBusyError());

const entryLayer = (
  actionCommandClient: ReturnType<typeof fakeActionCommandClient>,
  syncPushClient = fakeSyncPushClient(() =>
    Effect.die(new Error("Unexpected sync push"))
  )
) =>
  WorkspaceCommands.layer.pipe(
    Layer.provide(CommandOutbox.layer),
    Layer.provideMerge(
      Layer.mergeAll(
        actionCommandClient.layer,
        syncPushClient.layer,
        Reactivity.layer,
        AtomRegistry.layer,
        TestClock.layer()
      )
    )
  );

const mutateWhileTimePasses = Effect.fnUntraced(function* (
  mutation: DisconnectIntegrationCommand
) {
  const workspaceCommands = yield* WorkspaceCommands;

  const fiber = yield* Effect.forkChild(
    Effect.exit(workspaceCommands.mutate(workspaceId, mutation))
  );

  yield* Effect.yieldNow;
  yield* TestClock.adjust("1 minute");

  return yield* Fiber.join(fiber);
});

describe(WorkspaceCommands, () => {
  it("sends an Action again while its Workspace is busy, then succeeds", async () => {
    const actionCommandClient = busyOnce();

    const exit = await Effect.runPromise(
      mutateWhileTimePasses(disconnect()).pipe(
        Effect.provide(entryLayer(actionCommandClient))
      )
    );

    expect(Exit.isSuccess(exit)).toBe(true);
    expect(
      actionCommandClient.calls.map(({ headers }) => headers)
    ).toStrictEqual([
      { [workspaceIdHeader]: workspaceId },
      { [workspaceIdHeader]: workspaceId },
    ]);
  });

  it("sends an Action again in the same envelope when its outcome is unknown", async () => {
    const actionCommandClient = failOnce(
      new HttpApiError.InternalServerError()
    );

    const exit = await Effect.runPromise(
      mutateWhileTimePasses(disconnect()).pipe(
        Effect.provide(entryLayer(actionCommandClient))
      )
    );

    const [first, retry] = actionCommandClient.calls;

    expect(Exit.isSuccess(exit)).toBe(true);
    expect(actionCommandClient.calls).toHaveLength(2);
    expect(retry?.envelope).toStrictEqual(first?.envelope);
  });

  it("does not send an Action again once the server refused this desktop build", async () => {
    const actionCommandClient = busyOnce();

    const exit = await Effect.runPromise(
      Effect.gen(function* () {
        const atomRegistry = yield* AtomRegistry.AtomRegistry;
        atomRegistry.set(isDesktopOutdatedAtom, true);

        return yield* mutateWhileTimePasses(disconnect());
      }).pipe(Effect.provide(entryLayer(actionCommandClient)))
    );

    expect(Exit.findErrorOption(exit)).toStrictEqual(
      Option.some(new WorkspaceBusyError())
    );
    expect(actionCommandClient.calls).toHaveLength(1);
  });

  it("refreshes the Workspace's data after an Action", async () => {
    const actionCommandClient = fakeActionCommandClient({
      "integration/DisconnectIntegration": () => Effect.void,
    });

    const refreshes = await Effect.runPromise(
      Effect.gen(function* () {
        const reactivity = yield* Reactivity.Reactivity;
        const workspaceCommands = yield* WorkspaceCommands;

        let count = 0;

        const unregister = reactivity.registerUnsafe(
          workspaceReactivityKeys("projects")(workspaceId),
          () => {
            count += 1;
          }
        );

        yield* workspaceCommands.mutate(workspaceId, disconnect());

        unregister();

        return count;
      }).pipe(Effect.provide(entryLayer(actionCommandClient)))
    );

    expect(refreshes).toBe(1);
  });

  it("sends a Sync Command through the outbox, not as an Action", async () => {
    const actionCommandClient = fakeActionCommandClient({});

    const syncPushClient = fakeSyncPushClient(({ groups }) =>
      Effect.succeed(
        groups
          .flat()
          .map(({ commandId }) =>
            makeAppliedOutcome("activity/DeleteActivity", commandId, undefined)
          )
      )
    );

    const deleteActivity = DeleteActivityCommand.make({
      activityId: ActivityId.make(generateUuid()),
    });

    await Effect.runPromise(
      Effect.gen(function* () {
        const workspaceCommands = yield* WorkspaceCommands;

        yield* workspaceCommands.mutate(workspaceId, deleteActivity);
      }).pipe(Effect.provide(entryLayer(actionCommandClient, syncPushClient)))
    );

    expect(syncPushClient.calls).toHaveLength(1);
    expect(actionCommandClient.calls).toHaveLength(0);
  });
});
