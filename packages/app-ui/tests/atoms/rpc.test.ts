import type { ActionCommand } from "@recount/domain/command";
import { WorkspaceName } from "@recount/domain/workspace";
import {
  generateUuid,
  Slug,
  WorkspaceBusyError,
  WorkspaceId,
} from "@recount/kernel";
import type { WorkspaceView } from "@recount/protocol/rpc/workspace";
import { DateTime, Effect } from "effect";
import { HttpApiError } from "effect/http-api";
import { Atom, AtomRegistry, Reactivity } from "effect/reactivity";
import type { AsyncResult } from "effect/reactivity";
import { describe, expect, expectTypeOf, it } from "vite-plus/test";

import { rpcMutation, rpcQuery } from "../../src/atoms/rpc.ts";
import type { AtomRpcTag } from "../../src/runtime/atom-rpc-client.ts";
import { appAtomRuntime } from "../../src/runtime/runtime.ts";
import { fakeAtomRpcClient } from "../harness/rpc-client.ts";
import { testAppLayer } from "../harness/test-app-layer.ts";

const workspace: WorkspaceView = {
  id: WorkspaceId.make(generateUuid()),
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

describe("unscoped RPC wrappers", () => {
  it("reads a query with its payload and headers", async () => {
    const atomRpcClient = fakeAtomRpcClient({
      "workspace/list": () => Effect.succeed([workspace]),
    });

    const registry = testAtomRegistry(atomRpcClient);

    const query = rpcQuery("workspace/list", {
      reactivityKeys: ["workspaces"],
    })(undefined, { headers: { "x-test": "value" } });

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

  it("gives one atom to equal payloads and options, and another to different ones", () => {
    const listWorkspaces = rpcQuery("workspace/list", {
      reactivityKeys: ["workspaces"],
    });

    const query = listWorkspaces(undefined);

    expect(listWorkspaces(undefined)).toBe(query);
    expect(
      listWorkspaces(undefined, { headers: { "x-test": "value" } })
    ).not.toBe(query);
    expect(listWorkspaces(undefined, { reactivityKeys: ["other"] })).not.toBe(
      query
    );
  });

  it("rejects Workspace-scoped RPC tags at the type level", () => {
    expectTypeOf<"activity/list">().not.toExtend<
      Parameters<typeof rpcQuery>[0]
    >();
    expectTypeOf<"support/send-message">().not.toExtend<
      Parameters<typeof rpcMutation>[0]
    >();
  });

  it("returns the mutation result and invalidates its keys", async () => {
    const atomRpcClient = fakeAtomRpcClient({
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
      }).pipe(
        Effect.provide([
          atomRpcClient.layer,
          Reactivity.layer,
          AtomRegistry.layer,
        ])
      )
    );

    expect(result).toStrictEqual(workspace);
    expect(invalidated).toStrictEqual(["workspaces"]);
    expect(atomRpcClient.calls).toStrictEqual([
      {
        tag: "workspace/create",
        payload: {
          name: "Design",
          slug: workspace.slug,
          timeZone: workspace.timeZone,
        },
        options: { headers: undefined },
      },
    ]);
  });
});

describe("a write sent by rpcMutation", () => {
  const createWorkspacePayload = {
    name: WorkspaceName.make("Design"),
    slug: workspace.slug,
    timeZone: workspace.timeZone,
  };

  it("is sent again after WorkspaceBusyError, which the server answers before it applies anything", async () => {
    const answers = [
      Effect.fail(new WorkspaceBusyError()),
      Effect.succeed(workspace),
    ];

    const atomRpcClient = fakeAtomRpcClient({
      "workspace/create": () =>
        answers.shift() ?? Effect.die(new Error("Sent too often")),
    });

    const createWorkspace = rpcMutation("workspace/create", {
      reactivityKeys: ["workspaces"],
    });

    const result = await Effect.runPromise(
      createWorkspace(createWorkspacePayload).pipe(
        Effect.provide([
          atomRpcClient.layer,
          Reactivity.layer,
          AtomRegistry.layer,
        ])
      )
    );

    expect(result).toStrictEqual(workspace);
    expect(atomRpcClient.calls).toHaveLength(2);
  });

  it("is sent once when its outcome is unknown, because it carries no idempotencyKey the server could replay", async () => {
    const failure = new HttpApiError.InternalServerError();

    const atomRpcClient = fakeAtomRpcClient({
      "workspace/create": () => Effect.fail(failure),
    });

    const createWorkspace = rpcMutation("workspace/create", {
      reactivityKeys: ["workspaces"],
    });

    await expect(
      Effect.runPromise(
        Effect.flip(
          createWorkspace(createWorkspacePayload).pipe(
            Effect.provide([
              atomRpcClient.layer,
              Reactivity.layer,
              AtomRegistry.layer,
            ])
          )
        )
      )
    ).resolves.toBe(failure);
    expect(atomRpcClient.calls).toHaveLength(1);
  });
});

describe("the RPCs that atoms call", () => {
  it("leave out every RPC that carries a Workspace Command, which only command/ sends", () => {
    expectTypeOf<
      Extract<AtomRpcTag, ActionCommand["_tag"] | "sync/push">
    >().toBeNever();
    expectTypeOf<"client/list">().toExtend<AtomRpcTag>();
  });
});
