import { Activity, ActivityName } from "@recount/domain/activity";
import { SupportMessage } from "@recount/domain/support";
import { ActivityId, WorkspaceId, generateUuid } from "@recount/kernel";
import { workspaceIdHeader } from "@recount/protocol/workspace";
import { Effect } from "effect";
import { Atom, AtomRegistry, Reactivity } from "effect/reactivity";
import type { AsyncResult } from "effect/reactivity";
import { describe, expect, expectTypeOf, it } from "vite-plus/test";

import { workspaceReactivityKeys } from "../../src/atoms/reactivity-keys.ts";
import { updateUserPreferencesMutation } from "../../src/atoms/user-preferences.ts";
import {
  workspaceMutation,
  workspaceQuery,
} from "../../src/atoms/workspace-rpc.ts";
import type { RunServices } from "../../src/hooks/use-run-effect.ts";
import { CurrentWorkspace } from "../../src/runtime/current-workspace.ts";
import { appAtomRuntime } from "../../src/runtime/runtime.ts";
import { fakeAtomRpcClient } from "../harness/rpc-client.ts";
import { testAppLayer } from "../harness/test-app-layer.ts";

const first = WorkspaceId.make(generateUuid());

const second = WorkspaceId.make(generateUuid());

const id = ActivityId.make(generateUuid());

const activity = Activity.make({ id, name: ActivityName.make("Design") });

describe("workspace RPC context", () => {
  it("never shares a query between workspaces", () => {
    const query = workspaceQuery("activity/get", {
      reactivityKeys: workspaceReactivityKeys("activities"),
    });

    expect(query(first, { id })).toBe(query(first, { id }));
    expect(query(first, { id })).not.toBe(query(second, { id }));
  });

  it("sends the Workspace in the headers and reads again when its keys are invalidated", async () => {
    const atomRpcClient = fakeAtomRpcClient({
      "activity/get": () => Effect.succeed(activity),
    });

    const registry = AtomRegistry.make({
      initialValues: [
        Atom.initialValue(
          appAtomRuntime.layer,
          testAppLayer(atomRpcClient.layer)
        ),
      ],
    });

    const invalidate = appAtomRuntime.fn<ReadonlyArray<string>>()((keys) =>
      Reactivity.invalidate(keys)
    );

    const activityKeys = workspaceReactivityKeys("activities");

    const result = workspaceQuery("activity/get", {
      reactivityKeys: activityKeys,
    })(first, { id });

    try {
      registry.mount(result);
      registry.mount(invalidate);

      await expect(
        Effect.runPromise(AtomRegistry.getResult(registry, result))
      ).resolves.toStrictEqual(activity);

      registry.set(invalidate, activityKeys(second));
      await Effect.runPromise(AtomRegistry.getResult(registry, invalidate));
      expect(atomRpcClient.calls).toHaveLength(1);

      registry.set(invalidate, activityKeys(first));
      await Effect.runPromise(AtomRegistry.getResult(registry, invalidate));
      await Effect.runPromise(
        AtomRegistry.getResult(registry, result, { suspendOnWaiting: true })
      );

      expect(atomRpcClient.calls).toStrictEqual([
        {
          tag: "activity/get",
          payload: { id },
          options: { headers: { [workspaceIdHeader]: first } },
        },
        {
          tag: "activity/get",
          payload: { id },
          options: { headers: { [workspaceIdHeader]: first } },
        },
      ]);
    } finally {
      registry.dispose();
    }

    expectTypeOf<
      AsyncResult.AsyncResult.Success<Atom.Type<typeof result>>
    >().toEqualTypeOf<Activity>();
    expectTypeOf<"activity/ActivityNotFoundError">().toExtend<
      Atom.Failure<typeof result>["_tag"]
    >();
  });

  it("sends each Workspace's header and invalidates only its keys", async () => {
    const atomRpcClient = fakeAtomRpcClient({
      "support/send-message": () => Effect.void,
    });

    const invalidated: Array<WorkspaceId> = [];

    const sendSupportMessage = workspaceMutation("support/send-message", {
      reactivityKeys: workspaceReactivityKeys("activities"),
    });

    const workspaceIds = [first, second];
    const message = SupportMessage.make("Hello");

    await Effect.runPromise(
      Effect.gen(function* () {
        const reactivity = yield* Reactivity.Reactivity;

        reactivity.registerUnsafe(
          workspaceReactivityKeys("activities")(first),
          () => {
            invalidated.push(first);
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

    expect(invalidated).toStrictEqual([first]);
    expect(atomRpcClient.calls).toStrictEqual(
      workspaceIds.map((workspaceId) => ({
        tag: "support/send-message",
        payload: { message },
        options: { headers: { [workspaceIdHeader]: workspaceId } },
      }))
    );
  });

  it("runs a Workspace write only inside a Workspace", () => {
    const sendSupportMessage = workspaceMutation("support/send-message", {
      reactivityKeys: workspaceReactivityKeys("activities"),
    });

    const message = SupportMessage.make("Hello");

    expectTypeOf(sendSupportMessage({ message })).not.toExtend<
      Effect.Effect<unknown, unknown, RunServices<true>>
    >();
    expectTypeOf(sendSupportMessage({ message })).toExtend<
      Effect.Effect<unknown, unknown, RunServices<false>>
    >();
    expectTypeOf(sendSupportMessage({ message })).not.toExtend<
      Effect.Effect<unknown, unknown, RunServices<boolean>>
    >();
    expectTypeOf(
      updateUserPreferencesMutation({ patch: { clockFormat: "24h" } })
    ).toExtend<Effect.Effect<unknown, unknown, RunServices<true>>>();
  });

  it("rejects non-Workspace RPC tags at the type level", () => {
    expectTypeOf<"workspace/list">().not.toExtend<
      Parameters<typeof workspaceQuery>[0]
    >();
    expectTypeOf<"identity/update-user-preferences">().not.toExtend<
      Parameters<typeof workspaceMutation>[0]
    >();
  });
});
