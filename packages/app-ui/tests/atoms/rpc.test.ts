import { Activity } from "@recount/domain/activity";
import { WorkspaceName } from "@recount/domain/workspace";
import { ActivityId, generateUuid, Slug, WorkspaceId } from "@recount/kernel";
import { DateTime, Duration, Effect, Layer, Option, Schema } from "effect";
import type { Headers } from "effect/http";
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
import type { RpcPayload } from "../../src/atoms/rpc.ts";
import { AppRpcClient } from "../../src/runtime/app-rpc-client.ts";

type FlatCall = (
  tag: "v1/workspace/create",
  payload: RpcPayload<"v1/workspace/create">,
  options: { readonly headers: Headers.Input | undefined }
) => Effect.Effect<unknown>;

vi.mock(import("../../src/env.ts"), () => ({
  env: {
    VITE_BACKEND_URL: "http://localhost:3001",
    VITE_POSTHOG_KEY: "test-key",
    VITE_POSTHOG_HOST: "https://us.i.posthog.com",
  },
}));

const activity = Schema.decodeSync(Activity)({
  id: ActivityId.make(generateUuid()),
  name: "Design",
  archivedAt: null,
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
    const registry = AtomRegistry.make();
    const source = Atom.make(AsyncResult.success([activity]));

    const request = vi.spyOn(AppRpcClient, "query").mockReturnValue(source);

    const mapped = rpcQuery("v1/activity/list", {
      reactivityKeys: ["activities"],
    });

    const payload = undefined;
    const options = { headers: { "x-test": "value" } };
    const query = mapped(payload, options);
    expect(request).toHaveBeenCalledExactlyOnceWith(
      "v1/activity/list",
      payload,
      {
        ...options,
        reactivityKeys: ["activities"],
        timeToLive: Duration.seconds(30),
      }
    );
    expect(mapped(payload, options)).toBe(query);
    expectTypeOf<
      AsyncResult.AsyncResult.Success<Atom.Type<typeof query>>
    >().toEqualTypeOf<ReadonlyArray<Activity>>();

    try {
      expect(AsyncResult.value(registry.get(query))).toStrictEqual(
        Option.some([activity])
      );
    } finally {
      registry.dispose();
    }
  });

  it("returns mutation results and forwards headers", async () => {
    const call = vi.fn<FlatCall>(() => Effect.succeed(workspace));

    const registry = AtomRegistry.make({
      initialValues: [
        Atom.initialValue(
          AppRpcClient.runtime.layer,
          Layer.mergeAll(
            Layer.succeed(
              AppRpcClient,
              // SAFETY: the tests call only the RPC tags they assert on, with the matching payload.
              // oxlint-disable-next-line anti-slop/no-chained-type-assertions, typescript/no-unsafe-type-assertion -- The flat client's overloads cannot be implemented by one fake.
              call as unknown as AppRpcClient["Service"]
            ),
            Reactivity.layer
          )
        ),
      ],
    });

    const mutation = rpcMutation(AppRpcClient.mutation("v1/workspace/create"), {
      reactivityKeys: ["workspaces"],
      headers: { "x-test": "value" },
    });

    try {
      registry.mount(mutation);
      registry.set(mutation, {
        name: "Design",
        slug: workspace.slug,
        timeZone: workspace.timeZone,
      });

      await expect(
        Effect.runPromise(AtomRegistry.getResult(registry, mutation))
      ).resolves.toStrictEqual(workspace);
      expect(call).toHaveBeenCalledExactlyOnceWith(
        "v1/workspace/create",
        { name: "Design", slug: workspace.slug, timeZone: workspace.timeZone },
        { headers: { "x-test": "value" } }
      );
    } finally {
      registry.dispose();
    }
  });
});
