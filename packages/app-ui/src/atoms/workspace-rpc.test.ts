import { Activity } from "@recount/domain/activity";
import { ActivityId, WorkspaceId, generateUUID } from "@recount/kernel";
import { WORKSPACE_ID_HEADER } from "@recount/protocol/workspace";
import { Duration, Effect, Layer } from "effect";
import type { Headers } from "effect/http";
import { AsyncResult, Atom, AtomRegistry, Reactivity } from "effect/reactivity";
import { RpcClient } from "effect/rpc";
import {
  afterEach,
  describe,
  expect,
  expectTypeOf,
  it,
  vi,
} from "vite-plus/test";

import { AppRpcClient } from "../runtime/rpc-client.ts";
import { workspaceReactivityKeys } from "./reactivity-keys.ts";
import type { RpcPayload } from "./rpc.ts";
import { workspaceMutation, workspaceQuery } from "./workspace-rpc.ts";

type FlatCall = (
  tag: "v1/activity/update",
  payload: RpcPayload<"v1/activity/update">,
  headers: Headers.Headers
) => Effect.Effect<unknown>;

/** Passes each call's headers, which the client reads from `RpcClient.CurrentHeaders`, to `call`. */
const fakeClient =
  (call: FlatCall) =>
  (tag: Parameters<FlatCall>[0], payload: Parameters<FlatCall>[1]) =>
    Effect.gen(function* () {
      return yield* call(tag, payload, yield* RpcClient.CurrentHeaders);
    });

vi.mock(import("../env.ts"), () => ({
  env: {
    VITE_BACKEND_URL: "http://localhost:3001",
    VITE_POSTHOG_KEY: "test-key",
    VITE_POSTHOG_HOST: "https://us.i.posthog.com",
  },
}));

const first = WorkspaceId.make(generateUUID());

const second = WorkspaceId.make(generateUUID());

const id = ActivityId.make(generateUUID());

describe("workspace RPC context", () => {
  afterEach(() => vi.restoreAllMocks());

  it("reuses equivalent query atoms without sharing across workspaces", () => {
    const query = workspaceQuery("v1/activity/get", {
      schema: Activity,
      reactivityKeys: workspaceReactivityKeys("activities"),
    });

    expect(query(first, { id })).toBe(query(first, { id }));
    expect(query(first, { id })).not.toBe(query(second, { id }));
  });

  it("forwards query headers and resolved keys while retaining endpoint types", () => {
    const source = Atom.make(
      AsyncResult.success({ id, name: "Design", archivedAt: null })
    );

    const request = vi.spyOn(AppRpcClient, "query").mockReturnValue(source);

    const query = workspaceQuery("v1/activity/get", {
      schema: Activity,
      reactivityKeys: workspaceReactivityKeys("activities"),
      idleTTL: Duration.seconds(30),
    });

    const result = query(first, { id });

    expect(result.idleTTL).toBe(30_000);

    expect(request).toHaveBeenCalledExactlyOnceWith(
      "v1/activity/get",
      { id },
      {
        headers: { [WORKSPACE_ID_HEADER]: first },
        reactivityKeys: [`workspace:${first}:activities`],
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
        { _tag: "rpc/v1/ActivityNotFoundError" }
      >
    >().not.toBeNever();
  });

  it("binds each Workspace's mutation to its headers", async () => {
    const call = vi.fn<FlatCall>(() =>
      Effect.succeed({ id, name: "Design", archivedAt: null })
    );

    const registry = AtomRegistry.make({
      initialValues: [
        Atom.initialValue(
          AppRpcClient.runtime.layer,
          Layer.mergeAll(
            Layer.succeed(
              AppRpcClient,
              // SAFETY: the tests call only the RPC tags they assert on, with the matching payload.
              // oxlint-disable-next-line anti-slop/no-chained-type-assertions, typescript/no-unsafe-type-assertion -- The flat client's overloads cannot be implemented by one fake.
              fakeClient(call) as unknown as AppRpcClient["Service"]
            ),
            Reactivity.layer
          )
        ),
      ],
    });

    const mutation = workspaceMutation("v1/activity/update", {
      schema: Activity,
      reactivityKeys: workspaceReactivityKeys("activities"),
    });

    try {
      expect(mutation(first)).toBe(mutation(first));
      expect(mutation(first)).not.toBe(mutation(second));

      const workspaceIds = [first, second];

      for (const workspaceId of workspaceIds) {
        registry.mount(mutation(workspaceId));
        registry.set(mutation(workspaceId), { id, patch: { name: "Design" } });
      }

      await Effect.runPromise(
        // oxlint-disable-next-line unicorn/no-array-method-this-argument -- Effect.forEach takes a function, not a thisArg.
        Effect.forEach(workspaceIds, (workspaceId) =>
          AtomRegistry.getResult(registry, mutation(workspaceId))
        )
      );

      for (const [index, workspaceId] of workspaceIds.entries()) {
        expect(call).toHaveBeenNthCalledWith(
          index + 1,
          "v1/activity/update",
          { id, patch: { name: "Design" } },
          expect.objectContaining({ [WORKSPACE_ID_HEADER]: workspaceId })
        );
      }
    } finally {
      registry.dispose();
    }
  });
});
