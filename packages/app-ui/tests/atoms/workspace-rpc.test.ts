import { Activity, ActivityName } from "@recount/domain/activity";
import { ActivityId, WorkspaceId, generateUuid } from "@recount/kernel";
import { workspaceIdHeader } from "@recount/protocol/workspace";
import { Effect } from "effect";
import { Atom, AtomRegistry, Reactivity } from "effect/reactivity";
import type { AsyncResult } from "effect/reactivity";
import { describe, expect, expectTypeOf, it, vi } from "vite-plus/test";

import { workspaceReactivityKeys } from "../../src/atoms/reactivity-keys.ts";
import { workspaceQuery } from "../../src/atoms/workspace-rpc.ts";
import { appAtomRuntime } from "../../src/runtime/runtime.ts";
import { fakeAtomRpcClient } from "../harness/rpc-client.ts";
import { testAppLayer } from "../harness/test-app-layer.ts";

vi.mock(import("../../src/env.ts"), () => ({
  env: {
    VITE_BACKEND_URL: "http://localhost:3001",
    VITE_POSTHOG_KEY: "test-key",
    VITE_POSTHOG_HOST: "https://us.i.posthog.com",
  },
}));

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

    const result = workspaceQuery("activity/get", {
      reactivityKeys: workspaceReactivityKeys("activities"),
    })(first, { id });

    try {
      registry.mount(result);
      registry.mount(invalidate);

      await expect(
        Effect.runPromise(AtomRegistry.getResult(registry, result))
      ).resolves.toStrictEqual(activity);

      registry.set(invalidate, [`workspace:${second}:activities`]);
      await Effect.runPromise(AtomRegistry.getResult(registry, invalidate));
      expect(atomRpcClient.calls).toHaveLength(1);

      registry.set(invalidate, [`workspace:${first}:activities`]);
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
});
