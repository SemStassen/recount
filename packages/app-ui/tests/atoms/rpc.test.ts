import { WorkspaceName } from "@recount/domain/workspace";
import { generateUuid, Slug, WorkspaceId } from "@recount/kernel";
import type { WorkspaceView } from "@recount/protocol/rpc";
import { DateTime, Duration, Effect } from "effect";
import { AsyncResult, Atom, Reactivity } from "effect/reactivity";
import {
  afterEach,
  describe,
  expect,
  expectTypeOf,
  it,
  vi,
} from "vite-plus/test";

import { rpcQuery, rpcMutation } from "../../src/atoms/rpc.ts";
import { AppRpcClient } from "../../src/runtime/app-rpc-client.ts";
import { fakeAppRpcClient } from "../harness/app-rpc-client.ts";

vi.mock(import("../../src/env.ts"), () => ({
  env: {
    VITE_BACKEND_URL: "http://localhost:3001",
    VITE_POSTHOG_KEY: "test-key",
    VITE_POSTHOG_HOST: "https://us.i.posthog.com",
  },
}));

const workspace: WorkspaceView = {
  id: WorkspaceId.make(generateUuid()),
  name: WorkspaceName.make("Design"),
  slug: Slug.make("design"),
  logoUrl: null,
  timeZone: DateTime.zoneMakeNamedUnsafe("UTC"),
};

describe("unscoped RPC wrappers", () => {
  afterEach(() => vi.restoreAllMocks());

  it("uses configured query keys and forwards per-call options", () => {
    const source = Atom.make(AsyncResult.success([workspace]));

    const request = vi.spyOn(AppRpcClient, "query").mockReturnValue(source);

    const mapped = rpcQuery("workspace/list", {
      reactivityKeys: ["workspaces"],
    });

    const payload = undefined;
    const options = { headers: { "x-test": "value" } };
    const query = mapped(payload, options);
    expect(request).toHaveBeenCalledExactlyOnceWith("workspace/list", payload, {
      ...options,
      reactivityKeys: ["workspaces"],
      timeToLive: Duration.seconds(30),
    });
    expect(mapped(payload, options)).toBe(query);
    expectTypeOf<
      AsyncResult.AsyncResult.Success<Atom.Type<typeof query>>
    >().toEqualTypeOf<ReadonlyArray<WorkspaceView>>();
  });

  it("rejects Workspace-scoped RPC tags at the type level", () => {
    expectTypeOf<"activity/list">().not.toExtend<
      Parameters<typeof rpcQuery>[0]
    >();
    expectTypeOf<"integration/disconnect">().not.toExtend<
      Parameters<typeof rpcMutation>[0]
    >();
  });

  it("returns the mutation result and invalidates its keys", async () => {
    const appRpcClient = fakeAppRpcClient({
      "workspace/create": () => Effect.succeed(workspace),
    });

    const invalidated: Array<string> = [];

    const createWorkspace = rpcMutation("workspace/create", {
      reactivityKeys: ["workspaces"],
    });

    const result = await Effect.runPromise(
      Effect.gen(function* () {
        const reactivity = yield* Reactivity.Reactivity;

        reactivity.registerUnsafe(["workspaces"], () => {
          invalidated.push("workspaces");
        });

        return yield* createWorkspace({
          name: WorkspaceName.make("Design"),
          slug: workspace.slug,
          timeZone: workspace.timeZone,
        });
      }).pipe(Effect.provide([appRpcClient.layer, Reactivity.layer]))
    );

    expect(result).toStrictEqual(workspace);
    expect(invalidated).toStrictEqual(["workspaces"]);
    expect(appRpcClient.calls).toStrictEqual([
      {
        tag: "workspace/create",
        payload: {
          name: "Design",
          slug: workspace.slug,
          timeZone: workspace.timeZone,
        },
        options: {},
      },
    ]);
  });
});
