import { Activity, ActivityName } from "@recount/domain/activity";
import type { ServerOnlyCommand } from "@recount/domain/command";
import { SupportMessage } from "@recount/domain/support";
import { WorkspaceName } from "@recount/domain/workspace";
import {
  ActivityId,
  generateUuid,
  Slug,
  WorkspaceBusyError,
  WorkspaceId,
} from "@recount/kernel";
import type { WorkspaceView } from "@recount/protocol/rpc/workspace";
import { workspaceIdHeader } from "@recount/protocol/workspace";
import { DateTime, Effect } from "effect";
import { HttpApiError } from "effect/http-api";
import { Atom, AtomRegistry, Reactivity } from "effect/reactivity";
import type { AsyncResult } from "effect/reactivity";
import { describe, expect, expectTypeOf, it } from "vite-plus/test";

import { workspaceReactivityKeys } from "../../src/atoms/reactivity-keys.ts";
import {
  userRequest,
  userQuery,
  workspaceRequest,
  workspaceQuery,
} from "../../src/atoms/rpc.ts";
import { updateUserPreferencesRequest } from "../../src/atoms/user-preferences.ts";
import type { AtomRpcTag } from "../../src/runtime/atom-rpc-client.ts";
import { CurrentWorkspace } from "../../src/runtime/current-workspace.ts";
import { appAtomRuntime } from "../../src/runtime/runtime.ts";
import type {
  WorkspaceUiServices,
  UserUiServices,
} from "../../src/runtime/ui-services.ts";
import { fakeAtomRpcClient } from "../harness/rpc-client.ts";
import { testAppLayer } from "../harness/test-app-layer.ts";

const firstWorkspaceId = WorkspaceId.make(generateUuid());
const secondWorkspaceId = WorkspaceId.make(generateUuid());
const activityId = ActivityId.make(generateUuid());

const activity = Activity.make({
  id: activityId,
  name: ActivityName.make("Design"),
});

const workspace: WorkspaceView = {
  id: firstWorkspaceId,
  name: WorkspaceName.make("Design"),
  slug: Slug.make("design"),
  logoUrl: null,
  timeZone: DateTime.zoneMakeNamedUnsafe("UTC"),
};

const testAtomRegistry = (
  atomRpcClient: ReturnType<typeof fakeAtomRpcClient>
) =>
  AtomRegistry.make({
    initialValues: [
      Atom.initialValue(
        appAtomRuntime.layer,
        testAppLayer(atomRpcClient.layer)
      ),
    ],
  });

describe("userQuery and userRequest", () => {
  it("reads a query with its payload and headers and deduplicates equal keys", async () => {
    const atomRpcClient = fakeAtomRpcClient({
      "workspace/list": () => Effect.succeed([workspace]),
    });

    const registry = testAtomRegistry(atomRpcClient);

    const listWorkspaces = userQuery("workspace/list", {
      reactivityKeys: ["workspaces"],
    });

    const query = listWorkspaces(undefined, { headers: { "x-test": "value" } });

    expect(listWorkspaces(undefined)).toBe(listWorkspaces(undefined));
    expect(query).not.toBe(listWorkspaces(undefined));

    try {
      await expect(
        Effect.runPromise(AtomRegistry.getResult(registry, query))
      ).resolves.toStrictEqual([workspace]);
      expect(atomRpcClient.calls).toStrictEqual([
        {
          tag: "workspace/list",
          payload: undefined,
          options: { headers: { "x-test": "value" } },
        },
      ]);
      expectTypeOf<
        AsyncResult.AsyncResult.Success<Atom.Type<typeof query>>
      >().toEqualTypeOf<ReadonlyArray<WorkspaceView>>();
    } finally {
      registry.dispose();
    }
  });

  it("retries userRequest on WorkspaceBusyError, does not retry unknown outcomes, and invalidates keys", async () => {
    const payload = {
      name: WorkspaceName.make("Design"),
      slug: workspace.slug,
      timeZone: workspace.timeZone,
    };

    const answers = [
      Effect.fail(new WorkspaceBusyError()),
      Effect.succeed(workspace),
    ];

    const retryingClient = fakeAtomRpcClient({
      "workspace/create": () =>
        answers.shift() ?? Effect.die(new Error("Sent too often")),
    });

    const invalidated: Array<string> = [];

    const createWorkspace = userRequest("workspace/create", {
      reactivityKeys: ["workspaces"],
    });

    const result = await Effect.runPromise(
      Effect.gen(function* () {
        const reactivity = yield* Reactivity.Reactivity;

        reactivity.registerUnsafe(["workspaces"], () => {
          invalidated.push("workspaces");
        });

        return yield* createWorkspace(payload);
      }).pipe(
        Effect.provide([
          retryingClient.layer,
          Reactivity.layer,
          AtomRegistry.layer,
        ])
      )
    );

    expect(result).toStrictEqual(workspace);
    expect(retryingClient.calls).toHaveLength(2);
    expect(invalidated).toStrictEqual(["workspaces"]);

    const failure = new HttpApiError.InternalServerError();

    const failingClient = fakeAtomRpcClient({
      "workspace/create": () => Effect.fail(failure),
    });

    await expect(
      Effect.runPromise(
        Effect.flip(
          createWorkspace(payload).pipe(
            Effect.provide([
              failingClient.layer,
              Reactivity.layer,
              AtomRegistry.layer,
            ])
          )
        )
      )
    ).resolves.toBe(failure);
    expect(failingClient.calls).toHaveLength(1);
  });
});

describe("workspaceQuery and workspaceRequest", () => {
  it("scopes queries by Workspace header and invalidates only that Workspace's keys", async () => {
    const atomRpcClient = fakeAtomRpcClient({
      "activity/get": () => Effect.succeed(activity),
    });

    const registry = testAtomRegistry(atomRpcClient);

    const invalidate = appAtomRuntime.fn<ReadonlyArray<string>>()((keys) =>
      Reactivity.invalidate(keys)
    );

    const activityKeys = workspaceReactivityKeys("activities");

    const getActivity = workspaceQuery("activity/get", {
      reactivityKeys: activityKeys,
    });

    const firstQuery = getActivity(firstWorkspaceId, { id: activityId });

    expect(firstQuery).toBe(getActivity(firstWorkspaceId, { id: activityId }));
    expect(firstQuery).not.toBe(
      getActivity(secondWorkspaceId, { id: activityId })
    );

    try {
      registry.mount(firstQuery);
      registry.mount(invalidate);

      await expect(
        Effect.runPromise(AtomRegistry.getResult(registry, firstQuery))
      ).resolves.toStrictEqual(activity);

      registry.set(invalidate, activityKeys(secondWorkspaceId));
      await Effect.runPromise(AtomRegistry.getResult(registry, invalidate));
      expect(atomRpcClient.calls).toHaveLength(1);

      registry.set(invalidate, activityKeys(firstWorkspaceId));
      await Effect.runPromise(AtomRegistry.getResult(registry, invalidate));
      await Effect.runPromise(
        AtomRegistry.getResult(registry, firstQuery, { suspendOnWaiting: true })
      );

      expect(atomRpcClient.calls).toHaveLength(2);
      expect(atomRpcClient.calls[0]?.options).toStrictEqual({
        headers: { [workspaceIdHeader]: firstWorkspaceId },
      });
    } finally {
      registry.dispose();
    }
  });

  it("sends each Workspace's header from CurrentWorkspace and invalidates only its keys", async () => {
    const atomRpcClient = fakeAtomRpcClient({
      "support/send-message": () => Effect.void,
    });

    const invalidated: Array<WorkspaceId> = [];

    const sendSupportMessage = workspaceRequest("support/send-message", {
      reactivityKeys: workspaceReactivityKeys("activities"),
    });

    const workspaceIds = [firstWorkspaceId, secondWorkspaceId];
    const message = SupportMessage.make("Hello");

    await Effect.runPromise(
      Effect.gen(function* () {
        const reactivity = yield* Reactivity.Reactivity;

        reactivity.registerUnsafe(
          workspaceReactivityKeys("activities")(firstWorkspaceId),
          () => {
            invalidated.push(firstWorkspaceId);
          }
        );

        yield* Effect.forEach(workspaceIds, (workspaceId) =>
          sendSupportMessage({ message }).pipe(
            Effect.provideService(CurrentWorkspace, { id: workspaceId })
          )
        );
      }).pipe(
        Effect.provide([
          atomRpcClient.layer,
          Reactivity.layer,
          AtomRegistry.layer,
        ])
      )
    );

    expect(invalidated).toStrictEqual([firstWorkspaceId]);
    expect(atomRpcClient.calls).toStrictEqual(
      workspaceIds.map((workspaceId) => ({
        tag: "support/send-message",
        payload: { message },
        options: { headers: { [workspaceIdHeader]: workspaceId } },
      }))
    );
  });

  it("enforces RPC scope and excludes Workspace Command RPCs at the type level", () => {
    expectTypeOf<
      Extract<AtomRpcTag, ServerOnlyCommand["_tag"] | "sync/push">
    >().toBeNever();
    expectTypeOf<"activity/list">().not.toExtend<
      Parameters<typeof userQuery>[0]
    >();
    expectTypeOf<"support/send-message">().not.toExtend<
      Parameters<typeof userRequest>[0]
    >();
    expectTypeOf<"workspace/list">().not.toExtend<
      Parameters<typeof workspaceQuery>[0]
    >();
    expectTypeOf<"identity/update-user-preferences">().not.toExtend<
      Parameters<typeof workspaceRequest>[0]
    >();

    const sendSupportMessage = workspaceRequest("support/send-message", {
      reactivityKeys: workspaceReactivityKeys("activities"),
    });

    const message = SupportMessage.make("Hello");

    expectTypeOf(sendSupportMessage({ message })).not.toExtend<
      Effect.Effect<unknown, unknown, UserUiServices>
    >();
    expectTypeOf(sendSupportMessage({ message })).toExtend<
      Effect.Effect<unknown, unknown, WorkspaceUiServices>
    >();
    expectTypeOf(
      updateUserPreferencesRequest({ patch: { clockFormat: "24h" } })
    ).toExtend<Effect.Effect<unknown, unknown, UserUiServices>>();
  });
});
