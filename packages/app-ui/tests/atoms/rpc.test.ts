import { Activity, ActivityName } from "@recount/domain/activity";
import { WorkspaceName } from "@recount/domain/workspace";
import { ActivityId, generateUuid, Slug, WorkspaceId } from "@recount/kernel";
import { DateTime, Duration, Effect, Layer } from "effect";
import { KeyValueStore } from "effect/persistence";
import { AsyncResult, Atom, AtomRegistry, Reactivity } from "effect/reactivity";
import {
  afterEach,
  describe,
  expect,
  expectTypeOf,
  it,
  vi,
} from "vite-plus/test";

import { rpcQuery, rpcMutation } from "../../src/atoms/rpc.ts";
import { CommandClient } from "../../src/command/command-client.ts";
import { Analytics } from "../../src/runtime/analytics.ts";
import { AppRpcClient } from "../../src/runtime/app-rpc-client.ts";
import { BetterAuthClient } from "../../src/runtime/better-auth-client.ts";
import { appAtomRuntime } from "../../src/runtime/runtime.ts";
import { fakeMutationRpcClient } from "../harness/app-rpc-client.ts";

vi.mock(import("../../src/env.ts"), () => ({
  env: {
    VITE_BACKEND_URL: "http://localhost:3001",
    VITE_POSTHOG_KEY: "test-key",
    VITE_POSTHOG_HOST: "https://us.i.posthog.com",
  },
}));

const activity = Activity.make({
  id: ActivityId.make(generateUuid()),
  name: ActivityName.make("Design"),
});

const workspace = {
  id: WorkspaceId.make(generateUuid()),
  name: WorkspaceName.make("Design"),
  slug: Slug.make("design"),
  logoUrl: null,
  timeZone: DateTime.zoneMakeNamedUnsafe("UTC"),
};

describe("unscoped RPC wrappers", () => {
  afterEach(() => vi.restoreAllMocks());

  it("uses configured query keys and forwards per-call options", () => {
    const source = Atom.make(AsyncResult.success([activity]));

    const request = vi.spyOn(AppRpcClient, "query").mockReturnValue(source);

    const mapped = rpcQuery("activity/list", {
      reactivityKeys: ["activities"],
    });

    const payload = undefined;
    const options = { headers: { "x-test": "value" } };
    const query = mapped(payload, options);
    expect(request).toHaveBeenCalledExactlyOnceWith("activity/list", payload, {
      ...options,
      reactivityKeys: ["activities"],
      timeToLive: Duration.seconds(30),
    });
    expect(mapped(payload, options)).toBe(query);
    expectTypeOf<
      AsyncResult.AsyncResult.Success<Atom.Type<typeof query>>
    >().toEqualTypeOf<ReadonlyArray<Activity>>();
  });

  it("returns mutation results and forwards headers", async () => {
    const rpcClientFake = fakeMutationRpcClient({
      "workspace/CreateWorkspace": () => Effect.succeed(workspace),
    });

    const registry = AtomRegistry.make({
      initialValues: [
        Atom.initialValue(
          appAtomRuntime.layer,
          Layer.mergeAll(
            rpcClientFake.layer,
            Reactivity.layer,
            Layer.mock(CommandClient)({}),
            Layer.mock(BetterAuthClient)({}),
            KeyValueStore.layerMemory,
            Layer.mock(Analytics)({})
          )
        ),
      ],
    });

    const mutation = rpcMutation("workspace/CreateWorkspace", {
      reactivityKeys: ["workspaces"],
      headers: { "x-test": "value" },
    });

    try {
      registry.mount(mutation);
      registry.set(mutation, {
        name: WorkspaceName.make("Design"),
        slug: workspace.slug,
        timeZone: workspace.timeZone,
      });

      await expect(
        Effect.runPromise(AtomRegistry.getResult(registry, mutation))
      ).resolves.toStrictEqual(workspace);
      expect(rpcClientFake.calls).toStrictEqual([
        {
          tag: "workspace/CreateWorkspace",
          payload: {
            name: "Design",
            slug: workspace.slug,
            timeZone: workspace.timeZone,
          },
          options: { headers: { "x-test": "value" } },
        },
      ]);
    } finally {
      registry.dispose();
    }
  });
});
