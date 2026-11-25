import { Activity, ActivityName } from "@recount/domain/activity";
import {
  ActivityId,
  IntegrationId,
  WorkspaceId,
  generateUuid,
} from "@recount/kernel";
import { workspaceIdHeader } from "@recount/protocol/workspace";
import { Duration, Effect } from "effect";
import { AsyncResult, Atom, Reactivity } from "effect/reactivity";
import {
  afterEach,
  describe,
  expect,
  expectTypeOf,
  it,
  vi,
} from "vite-plus/test";

import { workspaceReactivityKeys } from "../../src/atoms/reactivity-keys.ts";
import { updateUserPreferencesMutation } from "../../src/atoms/user-preferences.ts";
import {
  workspaceMutation,
  workspaceQuery,
} from "../../src/atoms/workspace-rpc.ts";
import type { RunServices } from "../../src/hooks/use-run-effect.ts";
import { AppRpcClient } from "../../src/runtime/app-rpc-client.ts";
import { CurrentWorkspace } from "../../src/runtime/current-workspace.ts";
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
        { _tag: "rpc/ActivityNotFoundError" }
      >
    >().not.toBeNever();
  });

  it("sends each Workspace's header and invalidates only its keys", async () => {
    const appRpcClient = fakeAppRpcClient({
      "integration/disconnect": () => Effect.void,
    });

    const invalidated: Array<WorkspaceId> = [];

    const disconnectIntegration = workspaceMutation("integration/disconnect", {
      reactivityKeys: workspaceReactivityKeys("integrations"),
    });

    const workspaceIds = [first, second];

    await Effect.runPromise(
      Effect.gen(function* () {
        const reactivity = yield* Reactivity.Reactivity;

        reactivity.registerUnsafe(
          workspaceReactivityKeys("integrations")(first),
          () => {
            invalidated.push(first);
          }
        );

        yield* Effect.forEach(workspaceIds, (workspaceId) =>
          disconnectIntegration({ id: integrationId }).pipe(
            Effect.provideService(CurrentWorkspace, { id: workspaceId })
          )
        );
      }).pipe(Effect.provide([appRpcClient.layer, Reactivity.layer]))
    );

    expect(invalidated).toStrictEqual([first]);
    expect(appRpcClient.calls).toStrictEqual(
      workspaceIds.map((workspaceId) => ({
        tag: "integration/disconnect",
        payload: { id: integrationId },
        options: { headers: { [workspaceIdHeader]: workspaceId } },
      }))
    );
  });

  it("runs a Workspace write only inside a Workspace", () => {
    const disconnectIntegration = workspaceMutation("integration/disconnect", {
      reactivityKeys: workspaceReactivityKeys("integrations"),
    });

    expectTypeOf(disconnectIntegration({ id: integrationId })).not.toExtend<
      Effect.Effect<unknown, unknown, RunServices<true>>
    >();
    expectTypeOf(disconnectIntegration({ id: integrationId })).toExtend<
      Effect.Effect<unknown, unknown, RunServices<false>>
    >();
    expectTypeOf(disconnectIntegration({ id: integrationId })).not.toExtend<
      Effect.Effect<unknown, unknown, RunServices<boolean>>
    >();
    expectTypeOf(
      updateUserPreferencesMutation({ clockFormat: "24h" })
    ).toExtend<Effect.Effect<unknown, unknown, RunServices<true>>>();
  });

  it("rejects non-Workspace RPC tags at the type level", () => {
    expectTypeOf<"workspace/list">().not.toExtend<
      Parameters<typeof workspaceQuery>[0]
    >();
    expectTypeOf<"user-preferences/update">().not.toExtend<
      Parameters<typeof workspaceMutation>[0]
    >();
  });
});
