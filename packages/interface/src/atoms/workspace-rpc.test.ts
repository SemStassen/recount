import { ActivityId, WorkspaceId, generateUUID } from "@recount/kernel";
import { Activity } from "@recount/modules/activity";
import { WORKSPACE_ID_HEADER } from "@recount/protocol/workspace";
import { Option, Schema } from "effect";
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

const response = {
  id,
  name: "Design",
  archivedAt: null,
};

describe("workspace entity RPC helpers", () => {
  afterEach(() => vi.restoreAllMocks());

  it("reuses query atoms for equivalent payloads and isolates workspaces", () => {
    const get = workspaceQuery("v1/activity/get", { schema: Activity });

    const list = workspaceQuery("v1/activity/list", {
      schema: Schema.Array(Activity),
    });

    expect(get(first, { id })).toBe(get(first, { id }));
    expect(get(first, { id })).not.toBe(get(second, { id }));
    expect(list(first)).toBe(list(first));
    expect(list(first)).not.toBe(list(second));
  });

  it("binds mutation headers and invalidation keys while decoding returned entities", () => {
    const registry = AtomRegistry.make();
    const state = Atom.make(AsyncResult.success(response));

    const received: Array<{
      payload: { name: string };
      headers?: Headers.Input | undefined;
      reactivityKeys?:
        | ReadonlyArray<unknown>
        | Readonly<Record<string, ReadonlyArray<unknown>>>
        | undefined;
    }> = [];

    const mutation = Atom.writable(
      (get) => get(state),
      (ctx, input: (typeof received)[number] | Atom.Reset | Atom.Interrupt) => {
        if (input === Atom.Reset || input === Atom.Interrupt) {
          return;
        }

        received.push(input);
        ctx.set(
          state,
          AsyncResult.success({ ...response, name: input.payload.name })
        );
      }
    );

    const create = workspaceMutation(mutation, {
      schema: Activity,
    });

    expect(create(first)).toBe(create(first));

    try {
      registry.mount(create(first));
      registry.set(create(first), { payload: { name: "Development" } });
      expect(received[0]).toStrictEqual({
        payload: { name: "Development" },
        headers: { [WORKSPACE_ID_HEADER]: first },
        reactivityKeys: [`workspace:${first}:`],
      });
      expect(AsyncResult.value(registry.get(create(first)))).toStrictEqual(
        Option.some(
          Schema.decodeSync(Activity)({
            ...response,
            name: "Development",
          })
        )
      );
      registry.set(create(second), { payload: { name: "" } });
      expect(received[1]?.headers).toStrictEqual({
        [WORKSPACE_ID_HEADER]: second,
      });
      expect(
        Option.getOrThrow(AsyncResult.error(registry.get(create(second))))
      ).toBeInstanceOf(Schema.SchemaError);
    } finally {
      registry.dispose();
    }
  });
});

describe("workspace RPC context", () => {
  afterEach(() => vi.restoreAllMocks());

  it("forwards query payloads and workspace reactivity options", () => {
    const source = Atom.make(AsyncResult.success("wire value"));

    // This test substitutes a string response to isolate context forwarding.
    const request = vi
      .spyOn(AppRpcClient, "query")
      .mockImplementation(vi.fn().mockReturnValue(source));

    const query = workspaceQuery("v1/activity/get", {
      schema: Schema.String,
      reactivityKeys: ["timeTracking"],
    });

    const result = query(first, { id });
    expectTypeOf<
      AsyncResult.AsyncResult.Success<Atom.Type<typeof result>>
    >().toEqualTypeOf<string>();

    expect(request).toHaveBeenCalledExactlyOnceWith(
      "v1/activity/get",
      { id },
      {
        headers: { [WORKSPACE_ID_HEADER]: first },
        reactivityKeys: [`workspace:${first}:timeTracking`],
      }
    );
  });

  it("decodes mutation results and forwards reset and interrupt", () => {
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

    const mutation = Atom.writable(
      () => AsyncResult.success("wire value"),
      (_ctx, input: Parameters<typeof write>[0]) => {
        write(input);
      }
    );

    const scoped = workspaceMutation(mutation, {
      schema: Schema.String,
      reactivityKeys: ["timeTracking"],
    })(first);

    expectTypeOf<Atom.Success<typeof scoped>>().toEqualTypeOf<string>();

    try {
      registry.mount(scoped);
      registry.set(scoped, { payload: { name: "Design" } });
      expect(write).toHaveBeenLastCalledWith({
        payload: { name: "Design" },
        headers: { [WORKSPACE_ID_HEADER]: first },
        reactivityKeys: [`workspace:${first}:timeTracking`],
      });
      registry.set(scoped, Atom.Reset);
      expect(write).toHaveBeenLastCalledWith(Atom.Reset);
      registry.set(scoped, Atom.Interrupt);
      expect(write).toHaveBeenLastCalledWith(Atom.Interrupt);
      expect(AsyncResult.value(registry.get(scoped))).toStrictEqual(
        Option.some("wire value")
      );
    } finally {
      registry.dispose();
    }
  });

  it("infers mutation payloads and preserves only the endpoint's errors", () => {
    const archive = workspaceMutation(
      AppRpcClient.mutation("v1/activity/archive"),
      {
        schema: Activity,
      }
    );

    const mutation = archive(first);
    expectTypeOf<Atom.Success<typeof mutation>>().toEqualTypeOf<Activity>();
    expectTypeOf<Parameters<typeof mutation.write>[1]>().toEqualTypeOf<
      | { readonly payload: { readonly id: ActivityId } }
      | Atom.Reset
      | Atom.Interrupt
    >();
    expectTypeOf<
      Extract<
        Atom.Failure<typeof mutation>,
        { _tag: "rpc/v1/ActivityNotFoundError" }
      >
    >().not.toBeNever();
    expectTypeOf<
      Extract<
        Atom.Failure<typeof mutation>,
        { _tag: "rpc/v1/ClientNotFoundError" }
      >
    >().toBeNever();
    expectTypeOf<
      Extract<Atom.Failure<typeof mutation>, Schema.SchemaError>
    >().toEqualTypeOf<Schema.SchemaError>();
  });

  it("preserves typed query errors when decoding a response", () => {
    const query = workspaceQuery("v1/activity/get", { schema: Activity });

    const result = query(first, { id });
    expectTypeOf<
      AsyncResult.AsyncResult.Success<Atom.Type<typeof result>>
    >().toEqualTypeOf<Activity>();
    expectTypeOf<
      Extract<
        AsyncResult.AsyncResult.Failure<Atom.Type<typeof result>>,
        { _tag: "rpc/v1/ActivityNotFoundError" }
      >
    >().not.toBeNever();
    expectTypeOf<Parameters<typeof query>[1]>().toEqualTypeOf<{
      readonly id: ActivityId;
    }>();
    expectTypeOf<
      Extract<
        AsyncResult.AsyncResult.Failure<Atom.Type<typeof result>>,
        { _tag: "rpc/v1/ClientNotFoundError" }
      >
    >().toBeNever();
  });
});
