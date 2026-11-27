import { Activity, ActivityName } from "@recount/domain/activity";
import type { ActionCommand } from "@recount/domain/command";
import { WorkspaceName } from "@recount/domain/workspace";
import {
  ActivityId,
  generateUuid,
  Slug,
  WorkspaceBusyError,
  WorkspaceId,
} from "@recount/kernel";
import { DateTime, Effect } from "effect";
import { HttpApiError } from "effect/http-api";
import { Atom, AtomRegistry } from "effect/reactivity";
import type { AsyncResult } from "effect/reactivity";
import { describe, expect, expectTypeOf, it } from "vite-plus/test";

import { rpcQuery, rpcMutation } from "../../src/atoms/rpc.ts";
import type { AtomRpcTag } from "../../src/runtime/atom-rpc-client.ts";
import { appAtomRuntime } from "../../src/runtime/runtime.ts";
import { fakeAtomRpcClient } from "../harness/rpc-client.ts";
import { testAppLayer } from "../harness/test-app-layer.ts";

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
      "activity/list": () => Effect.succeed([activity]),
    });

    const registry = testAtomRegistry(atomRpcClient);

    const query = rpcQuery("activity/list", {
      reactivityKeys: ["activities"],
    })(undefined, { headers: { "x-test": "value" } });

    try {
      await expect(
        Effect.runPromise(AtomRegistry.getResult(registry, query))
      ).resolves.toStrictEqual([activity]);
      expect(atomRpcClient.calls).toStrictEqual([
        {
          tag: "activity/list",
          payload: undefined,
          options: { headers: { "x-test": "value" } },
        },
      ]);
      expectTypeOf<
        AsyncResult.AsyncResult.Success<Atom.Type<typeof query>>
      >().toEqualTypeOf<ReadonlyArray<Activity>>();
    } finally {
      registry.dispose();
    }
  });

  it("gives one atom to equal payloads and options, and another to different ones", () => {
    const getActivity = rpcQuery("activity/get", {
      reactivityKeys: ["activities"],
    });

    const query = getActivity({ id: activity.id });

    expect(getActivity({ id: ActivityId.make(activity.id) })).toBe(query);
    expect(getActivity({ id: ActivityId.make(generateUuid()) })).not.toBe(
      query
    );
    expect(
      getActivity({ id: activity.id }, { headers: { "x-test": "value" } })
    ).not.toBe(query);
    expect(
      getActivity({ id: activity.id }, { reactivityKeys: ["other"] })
    ).not.toBe(query);
  });

  it("reads a mounted query again after a mutation with one of its keys", async () => {
    const atomRpcClient = fakeAtomRpcClient({
      "workspace/list": () => Effect.succeed([]),
      "workspace/CreateWorkspace": () => Effect.succeed(workspace),
    });

    const registry = testAtomRegistry(atomRpcClient);

    const query = rpcQuery("workspace/list", {
      reactivityKeys: ["workspaces"],
    })();

    const mutation = rpcMutation("workspace/CreateWorkspace", {
      reactivityKeys: ["workspaces"],
    });

    try {
      registry.mount(query);
      registry.mount(mutation);
      await Effect.runPromise(AtomRegistry.getResult(registry, query));

      registry.set(mutation, {
        name: WorkspaceName.make("Design"),
        slug: workspace.slug,
        timeZone: workspace.timeZone,
      });
      await Effect.runPromise(AtomRegistry.getResult(registry, mutation));
      await Effect.runPromise(
        AtomRegistry.getResult(registry, query, { suspendOnWaiting: true })
      );

      expect(atomRpcClient.calls.map((call) => call.tag)).toStrictEqual([
        "workspace/list",
        "workspace/CreateWorkspace",
        "workspace/list",
      ]);
    } finally {
      registry.dispose();
    }
  });

  it("returns mutation results and forwards headers", async () => {
    const atomRpcClient = fakeAtomRpcClient({
      "workspace/CreateWorkspace": () => Effect.succeed(workspace),
    });

    const registry = testAtomRegistry(atomRpcClient);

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
      expect(atomRpcClient.calls).toStrictEqual([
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

describe("a User Command sent by rpcMutation", () => {
  const createWorkspace = {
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
      "workspace/CreateWorkspace": () =>
        answers.shift() ?? Effect.die(new Error("Sent too often")),
    });

    const registry = testAtomRegistry(atomRpcClient);

    const mutation = rpcMutation("workspace/CreateWorkspace", {
      reactivityKeys: ["workspaces"],
    });

    try {
      registry.mount(mutation);
      registry.set(mutation, createWorkspace);

      await expect(
        Effect.runPromise(
          AtomRegistry.getResult(registry, mutation, {
            suspendOnWaiting: true,
          })
        )
      ).resolves.toStrictEqual(workspace);
      expect(atomRpcClient.calls).toHaveLength(2);
    } finally {
      registry.dispose();
    }
  });

  it("is sent once when its outcome is unknown, because it carries no Command id the server could replay", async () => {
    const failure = new HttpApiError.InternalServerError();

    const atomRpcClient = fakeAtomRpcClient({
      "workspace/CreateWorkspace": () => Effect.fail(failure),
    });

    const registry = testAtomRegistry(atomRpcClient);

    const mutation = rpcMutation("workspace/CreateWorkspace", {
      reactivityKeys: ["workspaces"],
    });

    try {
      registry.mount(mutation);
      registry.set(mutation, createWorkspace);

      await expect(
        Effect.runPromise(
          Effect.flip(
            AtomRegistry.getResult(registry, mutation, {
              suspendOnWaiting: true,
            })
          )
        )
      ).resolves.toBe(failure);
      expect(atomRpcClient.calls).toHaveLength(1);
    } finally {
      registry.dispose();
    }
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
