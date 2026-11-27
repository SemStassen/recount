import { Activity, ActivityName } from "@recount/domain/activity";
import { SupportMessage } from "@recount/domain/support";
import { ActivityId, WorkspaceId, generateUuid } from "@recount/kernel";
import { workspaceIdHeader } from "@recount/protocol/workspace";
import { Effect } from "effect";
import { Atom, AtomRegistry, Reactivity } from "effect/reactivity";
import type { AsyncResult } from "effect/reactivity";
import { describe, expect, expectTypeOf, it } from "vite-plus/test";

import { workspaceReactivityKeys } from "../../src/atoms/reactivity-keys.ts";
import {
  workspaceMutation,
  workspaceQuery,
} from "../../src/atoms/workspace-rpc.ts";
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
    expectTypeOf<
      Extract<
        Atom.Failure<typeof result>,
        { _tag: "activity/ActivityNotFoundError" }
      >
    >().not.toBeNever();
  });

  it("gives each Workspace its own mutation, which sends that Workspace in the headers", async () => {
    const atomRpcClient = fakeAtomRpcClient({
      "support/send-message": () => Effect.void,
    });

    const registry = AtomRegistry.make({
      initialValues: [
        Atom.initialValue(
          appAtomRuntime.layer,
          testAppLayer(atomRpcClient.layer)
        ),
      ],
    });

    const sendSupportMessage = workspaceMutation("support/send-message", {
      reactivityKeys: () => [],
    });

    expect(sendSupportMessage(first)).toBe(sendSupportMessage(first));
    expect(sendSupportMessage(first)).not.toBe(sendSupportMessage(second));

    const mutation = sendSupportMessage(second);
    const message = SupportMessage.make("Hello");

    try {
      registry.mount(mutation);
      registry.set(mutation, { message });

      await Effect.runPromise(
        AtomRegistry.getResult(registry, mutation, { suspendOnWaiting: true })
      );

      expect(atomRpcClient.calls).toStrictEqual([
        {
          tag: "support/send-message",
          payload: { message },
          options: { headers: { [workspaceIdHeader]: second } },
        },
      ]);
    } finally {
      registry.dispose();
    }
  });
});
