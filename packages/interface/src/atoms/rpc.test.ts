import { ActivityId, generateUUID } from "@recount/kernel";
import { Activity } from "@recount/modules/activity";
import { Cause, Option, Schema } from "effect";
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
import { rpcQuery, rpcMutation } from "./rpc.ts";

vi.mock(import("../env.ts"), () => ({
  env: {
    VITE_BACKEND_URL: "http://localhost:3001",
    VITE_POSTHOG_KEY: "test-key",
    VITE_POSTHOG_HOST: "https://us.i.posthog.com",
  },
}));

const response = {
  id: ActivityId.make(generateUUID()),
  name: "Design",
  archivedAt: null,
};

const decode = <A, E>(result: AsyncResult.AsyncResult<A, E>) => {
  const registry = AtomRegistry.make();
  // Deliberately include malformed wire values to exercise domain decoding.
  vi.spyOn(AppRpcClient, "query").mockImplementation(
    vi.fn().mockReturnValue(Atom.make(result))
  );

  const query = rpcQuery("v1/activity/get", { schema: Activity })({
    id: response.id,
  });

  try {
    return registry.get(query);
  } finally {
    registry.dispose();
  }
};

describe("RPC domain mapping", () => {
  afterEach(() => vi.restoreAllMocks());

  it("decodes responses, preserves refresh metadata, and rejects invalid values", () => {
    const result = decode(
      AsyncResult.success(response, { waiting: true, timestamp: 123 })
    );

    expect(result).toStrictEqual(
      AsyncResult.success(Schema.decodeSync(Activity)(response), {
        waiting: true,
        timestamp: 123,
      })
    );

    const invalid = decode(AsyncResult.success({ ...response, name: "" }));

    expect(Option.getOrThrow(AsyncResult.error(invalid))).toBeInstanceOf(
      Schema.SchemaError
    );
  });

  it("preserves initial state and transport failures with validated stale data", () => {
    const initial = AsyncResult.initial(true);
    expect(decode(initial)).toBe(initial);
    const cause = Cause.fail("offline");

    const result = decode(
      AsyncResult.failure(cause, {
        waiting: true,
        previousSuccess: Option.some(
          AsyncResult.success(response, { timestamp: 123 })
        ),
      })
    );

    expect(result).toStrictEqual(
      AsyncResult.failure(cause, {
        waiting: true,
        previousSuccess: Option.some(
          AsyncResult.success(Schema.decodeSync(Activity)(response), {
            timestamp: 123,
          })
        ),
      })
    );
  });
});

describe("unscoped RPC wrappers", () => {
  afterEach(() => vi.restoreAllMocks());

  it("uses configured query keys and forwards per-call options", () => {
    const registry = AtomRegistry.make();
    const source = Atom.make(AsyncResult.success([response]));

    const request = vi.spyOn(AppRpcClient, "query").mockReturnValue(source);

    const mapped = rpcQuery("v1/activity/list", {
      schema: Schema.Array(Activity),
      reactivityKeys: ["activities"],
    });

    const payload = undefined;
    const options = { headers: { "x-test": "value" } };
    const query = mapped(payload, options);
    expect(request).toHaveBeenCalledExactlyOnceWith(
      "v1/activity/list",
      payload,
      { ...options, reactivityKeys: ["activities"] }
    );
    expect(mapped(payload, options)).toBe(query);
    expectTypeOf<
      AsyncResult.AsyncResult.Success<Atom.Type<typeof query>>
    >().toEqualTypeOf<ReadonlyArray<Activity>>();

    try {
      expect(AsyncResult.value(registry.get(query))).toStrictEqual(
        Option.some([Schema.decodeSync(Activity)(response)])
      );
    } finally {
      registry.dispose();
    }
  });

  it("decodes unscoped mutations and supplies default invalidation keys", () => {
    const registry = AtomRegistry.make();

    const write = vi.fn<
      (
        input:
          | {
              payload: { name: string };
              reactivityKeys?: ReadonlyArray<string>;
            }
          | Atom.Reset
          | Atom.Interrupt
      ) => void
    >();

    const source = Atom.writable(
      () => AsyncResult.success(response),
      (_ctx, input: Parameters<typeof write>[0]) => {
        write(input);
      }
    );

    const mutation = rpcMutation(source, {
      schema: Activity,
      reactivityKeys: ["workspaces"],
    });

    try {
      registry.set(mutation, { payload: { name: "Design" } });
      expect(write).toHaveBeenCalledExactlyOnceWith({
        payload: { name: "Design" },
        reactivityKeys: ["workspaces"],
      });
      expect(AsyncResult.value(registry.get(mutation))).toStrictEqual(
        Option.some(Schema.decodeSync(Activity)(response))
      );
      registry.set(mutation, Atom.Reset);
      expect(write).toHaveBeenLastCalledWith(Atom.Reset);
      registry.set(mutation, Atom.Interrupt);
      expect(write).toHaveBeenLastCalledWith(Atom.Interrupt);
    } finally {
      registry.dispose();
    }
  });
});
