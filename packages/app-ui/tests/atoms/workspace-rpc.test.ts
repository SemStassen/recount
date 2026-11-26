import { Activity, ActivityName } from "@recount/domain/activity";
import {
  ActivityId,
  IntegrationId,
  WorkspaceBusyError,
  WorkspaceId,
  generateUuid,
} from "@recount/kernel";
import { workspaceIdHeader } from "@recount/protocol/workspace";
import { Duration, Effect, Layer } from "effect";
import { AsyncResult, Atom, AtomRegistry, Reactivity } from "effect/reactivity";
import {
  afterEach,
  describe,
  expect,
  expectTypeOf,
  it,
  vi,
} from "vite-plus/test";

import { workspaceReactivityKeys } from "../../src/atoms/reactivity-keys.ts";
import type { RpcPayload } from "../../src/atoms/rpc.ts";
import {
  workspaceMutation,
  workspaceQuery,
} from "../../src/atoms/workspace-rpc.ts";
import { AppRpcClient } from "../../src/runtime/app-rpc-client.ts";
import { fakeAppRpcClient } from "../harness/app-rpc-client.ts";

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

const integrationId = IntegrationId.make(generateUuid());

describe("workspace RPC context", () => {
  afterEach(() => vi.restoreAllMocks());

  it("never shares a query between workspaces", () => {
    const query = workspaceQuery("activity/get", {
      reactivityKeys: workspaceReactivityKeys("activities"),
    });

    expect(query(first, { id })).not.toBe(query(second, { id }));
  });

  it("forwards query headers and resolved keys while retaining endpoint types", () => {
    const source = Atom.make(
      AsyncResult.success(
        Activity.make({ id, name: ActivityName.make("Design") })
      )
    );

    const request = vi.spyOn(AppRpcClient, "query").mockReturnValue(source);

    const query = workspaceQuery("activity/get", {
      reactivityKeys: workspaceReactivityKeys("activities"),
    });

    const result = query(first, { id });

    expect(request).toHaveBeenCalledExactlyOnceWith(
      "activity/get",
      { id },
      {
        headers: { [workspaceIdHeader]: first },
        reactivityKeys: [`workspace:${first}:activities`],
        timeToLive: Duration.seconds(30),
      }
    );
    expectTypeOf<
      AsyncResult.AsyncResult.Success<Atom.Type<typeof result>>
    >().toEqualTypeOf<Activity>();
    expectTypeOf<Parameters<typeof query>[1]>().toEqualTypeOf<{
      readonly id: ActivityId;
    }>();
    expectTypeOf<
      Extract<
        Atom.Failure<typeof result>,
        { _tag: "activity/ActivityNotFoundError" }
      >
    >().not.toBeNever();
  });

  it("binds each Workspace's mutation to its headers", async () => {
    const rpcClientFake = fakeAppRpcClient({
      "integration/DisconnectIntegration": () => Effect.void,
    });

    const registry = AtomRegistry.make({
      initialValues: [
        Atom.initialValue(
          AppRpcClient.runtime.layer,
          Layer.mergeAll(rpcClientFake.layer, Reactivity.layer)
        ),
      ],
    });

    const mutation = workspaceMutation(
      (payload: RpcPayload<"integration/DisconnectIntegration">, options) =>
        Effect.gen(function* () {
          const appRpcClient = yield* AppRpcClient;

          return yield* appRpcClient(
            "integration/DisconnectIntegration",
            payload,
            options
          );
        }),
      {
        reactivityKeys: workspaceReactivityKeys("integrations"),
      }
    );

    try {
      expect(mutation(first)).toBe(mutation(first));
      expect(mutation(first)).not.toBe(mutation(second));

      const workspaceIds = [first, second];

      for (const workspaceId of workspaceIds) {
        registry.mount(mutation(workspaceId));
        registry.set(mutation(workspaceId), { integrationId });
      }

      await Effect.runPromise(
        Effect.forEach(workspaceIds, (workspaceId) =>
          AtomRegistry.getResult(registry, mutation(workspaceId))
        )
      );

      expect(rpcClientFake.calls).toStrictEqual(
        workspaceIds.map((workspaceId) => ({
          tag: "integration/DisconnectIntegration",
          payload: { integrationId },
          options: { headers: { [workspaceIdHeader]: workspaceId } },
        }))
      );
    } finally {
      registry.dispose();
    }
  });

  it("retries a Workspace mutation when the Workspace is busy", async () => {
    let attempts = 0;

    const rpcClientFake = fakeAppRpcClient({
      "integration/DisconnectIntegration": () => {
        attempts += 1;

        return attempts === 1
          ? Effect.fail(new WorkspaceBusyError())
          : Effect.void;
      },
    });

    const registry = AtomRegistry.make({
      initialValues: [
        Atom.initialValue(
          AppRpcClient.runtime.layer,
          Layer.mergeAll(rpcClientFake.layer, Reactivity.layer)
        ),
      ],
    });

    const mutation = workspaceMutation(
      (payload: RpcPayload<"integration/DisconnectIntegration">, options) =>
        Effect.gen(function* () {
          const appRpcClient = yield* AppRpcClient;

          return yield* appRpcClient(
            "integration/DisconnectIntegration",
            payload,
            options
          );
        }),
      {
        reactivityKeys: workspaceReactivityKeys("integrations"),
      }
    );

    try {
      registry.mount(mutation(first));
      registry.set(mutation(first), { integrationId });

      await Effect.runPromise(
        AtomRegistry.getResult(registry, mutation(first))
      );

      expect(attempts).toBe(2);
    } finally {
      registry.dispose();
    }
  });
});
