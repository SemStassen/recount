import { Activity, ActivityName } from "@recount/domain/activity";
import { ActivityId, WorkspaceId, generateUuid } from "@recount/kernel";
import { workspaceIdHeader } from "@recount/protocol/workspace";
import { Duration, Effect, Layer, Redacted } from "effect";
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

const credentials = {
  provider: "float",
  secrets: { apiKey: Redacted.make("float-token") },
} as const;

describe("workspace RPC context", () => {
  afterEach(() => vi.restoreAllMocks());

  it("never shares a query between workspaces", () => {
    const query = workspaceQuery("activity/get", {
      reactivityKeys: workspaceReactivityKeys("activities"),
    });

    expect(query(first, { activityId: id })).not.toBe(
      query(second, { activityId: id })
    );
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

    const result = query(first, { activityId: id });

    expect(request).toHaveBeenCalledExactlyOnceWith(
      "activity/get",
      { activityId: id },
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
      readonly activityId: ActivityId;
    }>();
    expectTypeOf<
      Extract<
        Atom.Failure<typeof result>,
        { _tag: "activity/ActivityNotFoundError" }
      >
    >().not.toBeNever();
  });

  it("binds each Workspace's mutation to its headers", async () => {
    const appRpcClient = fakeAppRpcClient({
      "import/preview": () => Effect.succeed({ clients: [], projects: [] }),
    });

    const registry = AtomRegistry.make({
      initialValues: [
        Atom.initialValue(
          AppRpcClient.runtime.layer,
          Layer.mergeAll(appRpcClient.layer, Reactivity.layer)
        ),
      ],
    });

    const mutation = workspaceMutation(
      AppRpcClient.mutation("import/preview"),
      { reactivityKeys: workspaceReactivityKeys() }
    );

    try {
      expect(mutation(first)).toBe(mutation(first));
      expect(mutation(first)).not.toBe(mutation(second));

      const workspaceIds = [first, second];

      for (const workspaceId of workspaceIds) {
        registry.mount(mutation(workspaceId));
        registry.set(mutation(workspaceId), { credentials });
      }

      await Effect.runPromise(
        Effect.forEach(workspaceIds, (workspaceId) =>
          AtomRegistry.getResult(registry, mutation(workspaceId))
        )
      );

      expect(appRpcClient.calls).toStrictEqual(
        workspaceIds.map((workspaceId) => ({
          tag: "import/preview",
          payload: { credentials },
          options: { headers: { [workspaceIdHeader]: workspaceId } },
        }))
      );
    } finally {
      registry.dispose();
    }
  });
});
