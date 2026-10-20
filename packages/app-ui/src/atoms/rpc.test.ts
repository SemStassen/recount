import { Activity } from "@recount/domain/activity";
import { ActivityId, generateUUID } from "@recount/kernel";
import { Cause, Effect, Layer, Option, Schema } from "effect";
import type { Headers } from "effect/http";
import { AsyncResult, Atom, AtomRegistry, Reactivity } from "effect/reactivity";
import {
  afterEach,
  describe,
  expect,
  expectTypeOf,
  it,
  vi,
} from "vite-plus/test";

import { AppRpcClient } from "../runtime/rpc-client.ts";
import {
  acknowledge,
  acknowledgedQuery,
  upsertById,
} from "./acknowledged-query.ts";
import { rpcQuery, rpcMutation } from "./rpc.ts";
import type { RpcPayload } from "./rpc.ts";

type FlatCall = (
  tag: "v1/activity/create",
  payload: RpcPayload<"v1/activity/create">,
  options: { readonly headers: Headers.Input | undefined }
) => Effect.Effect<unknown>;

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

  it("decodes mutation responses and acknowledges them into cached queries", async () => {
    const call = vi.fn<FlatCall>(() => Effect.succeed(response));

    const registry = AtomRegistry.make({
      initialValues: [
        Atom.initialValue(
          AppRpcClient.runtime.layer,
          Layer.mergeAll(
            Layer.succeed(
              AppRpcClient,
              // SAFETY: the tests call only the RPC tags they assert on, with the matching payload.
              // oxlint-disable-next-line anti-slop/no-chained-type-assertions, typescript/no-unsafe-type-assertion -- The flat client's overloads cannot be implemented by one fake.
              call as unknown as AppRpcClient["Service"]
            ),
            Reactivity.layer
          )
        ),
      ],
    });

    const cached = acknowledgedQuery(
      Atom.make(AsyncResult.success<ReadonlyArray<Activity>>([]))
    );

    const uncached = acknowledgedQuery(
      Atom.make(AsyncResult.success<ReadonlyArray<Activity>>([]))
    );

    const mutation = rpcMutation("v1/activity/create", {
      schema: Activity,
      reactivityKeys: ["activities"],
      headers: { "x-test": "value" },
      acknowledge: ({ value }) => [
        acknowledge(
          cached,
          upsertById(value.id, () => value)
        ),
        acknowledge(
          uncached,
          upsertById(value.id, () => value)
        ),
      ],
    });

    try {
      registry.mount(cached);
      registry.mount(mutation);
      registry.set(mutation, { name: "Design" });

      const decoded = Schema.decodeSync(Activity)(response);

      await expect(
        Effect.runPromise(AtomRegistry.getResult(registry, mutation))
      ).resolves.toStrictEqual(decoded);
      expect(call).toHaveBeenCalledExactlyOnceWith(
        "v1/activity/create",
        { name: "Design" },
        { headers: { "x-test": "value" } }
      );
      expect(AsyncResult.value(registry.get(cached))).toStrictEqual(
        Option.some([decoded])
      );
      expect(registry.getNodes().has(uncached)).toBe(false);
    } finally {
      registry.dispose();
    }
  });
});
