import { ActivityId, WorkspaceId, generateUUID } from "@recount/kernel";
import { Activity } from "@recount/modules/activity";
import { WORKSPACE_ID_HEADER } from "@recount/protocol/workspace";
import { Duration, Schema } from "effect";
import type { Headers } from "effect/http";
import { AsyncResult, Atom, AtomRegistry } from "effect/reactivity";
import {
  afterEach,
  describe,
  expect,
  expectTypeOf,
  it,
  vi,
} from "vite-plus/test";

import { AppRpcClient } from "../lib/services/rpc-client.ts";
import {
  timeTrackingReactivityKeys,
  workspacesReactivityKeys,
} from "./reactivity-keys.ts";
import { workspaceMutation, workspaceQuery } from "./workspace-rpc.ts";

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
    const query = workspaceQuery("v1/activity/get", { schema: Activity });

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
      reactivityKeys: timeTrackingReactivityKeys,
      idleTTL: Duration.seconds(30),
    });

    const result = query(first, { id });

    expect(result.idleTTL).toBe(30_000);

    expect(request).toHaveBeenCalledExactlyOnceWith(
      "v1/activity/get",
      { id },
      {
        headers: { [WORKSPACE_ID_HEADER]: first },
        reactivityKeys: [`workspace:${first}:timeTracking`],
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

  it("binds each mutation's headers and keys and forwards reset and interrupt", () => {
    const registry = AtomRegistry.make();

    const write = vi.fn<
      (
        input:
          | {
              payload: { name: string };
              headers?: Headers.Input | undefined;
              reactivityKeys?:
                | ReadonlyArray<unknown>
                | Readonly<Record<string, ReadonlyArray<unknown>>>
                | undefined;
            }
          | Atom.Reset
          | Atom.Interrupt
      ) => void
    >();

    const source = Atom.writable(
      () => AsyncResult.success("response"),
      (_ctx, input: Parameters<typeof write>[0]) => {
        write(input);
      }
    );

    const scoped = workspaceMutation(source, { schema: Schema.String });

    const shared = workspaceMutation(source, {
      schema: Schema.String,
      reactivityKeys: workspacesReactivityKeys,
    });

    try {
      expect(scoped(first)).toBe(scoped(first));

      for (const workspaceId of [first, second]) {
        registry.set(scoped(workspaceId), { payload: { name: "Design" } });
        expect(write).toHaveBeenLastCalledWith({
          payload: { name: "Design" },
          headers: { [WORKSPACE_ID_HEADER]: workspaceId },
          reactivityKeys: [`workspace:${workspaceId}`],
        });
      }

      registry.set(shared(first), { payload: { name: "Renamed" } });
      expect(write).toHaveBeenLastCalledWith({
        payload: { name: "Renamed" },
        headers: { [WORKSPACE_ID_HEADER]: first },
        reactivityKeys: ["workspaces"],
      });
      registry.set(shared(first), Atom.Reset);
      expect(write).toHaveBeenLastCalledWith(Atom.Reset);
      registry.set(shared(first), Atom.Interrupt);
      expect(write).toHaveBeenLastCalledWith(Atom.Interrupt);
    } finally {
      registry.dispose();
    }
  });
});
