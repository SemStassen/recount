import { Activity, ActivityName } from "@recount/domain/activity";
import { ActivityId, WorkspaceId, generateUuid } from "@recount/kernel";
import { workspaceIdHeader } from "@recount/protocol/workspace";
import { Duration } from "effect";
import { AsyncResult, Atom } from "effect/reactivity";
import {
  afterEach,
  describe,
  expect,
  expectTypeOf,
  it,
  vi,
} from "vite-plus/test";

import { workspaceReactivityKeys } from "../../src/atoms/reactivity-keys.ts";
import { workspaceQuery } from "../../src/atoms/workspace-rpc.ts";
import { AppRpcClient } from "../../src/runtime/app-rpc-client.ts";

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
});
