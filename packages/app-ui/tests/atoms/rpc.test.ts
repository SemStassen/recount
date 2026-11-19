import { Activity } from "@recount/domain/activity";
import { Workspace } from "@recount/domain/workspace";
import {
  ActivityId,
  ClockFormat,
  generateUuid,
  Slug,
  Weekday,
  WorkspaceId,
} from "@recount/kernel";
import {
  Cause,
  DateTime,
  Duration,
  Effect,
  Layer,
  Option,
  Schema,
  Struct,
} from "effect";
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

import { rpcQuery, rpcMutation } from "../../src/atoms/rpc.ts";
import type { RpcPayload } from "../../src/atoms/rpc.ts";
import { AppRpcClient } from "../../src/runtime/app-rpc-client.ts";

type FlatCall = (
  tag: "v1/workspace/create",
  payload: RpcPayload<"v1/workspace/create">,
  options: { readonly headers: Headers.Input | undefined }
) => Effect.Effect<unknown>;

vi.mock(import("../../src/env.ts"), () => ({
  env: {
    VITE_BACKEND_URL: "http://localhost:3001",
    VITE_POSTHOG_KEY: "test-key",
    VITE_POSTHOG_HOST: "https://us.i.posthog.com",
  },
}));

const response = {
  id: ActivityId.make(generateUuid()),
  name: "Design",
  archivedAt: null,
};

const workspace = {
  id: WorkspaceId.make(generateUuid()),
  name: "Design",
  slug: Slug.make("design"),
  logoUrl: null,
  timeZone: DateTime.zoneMakeNamedUnsafe("UTC"),
};

const WorkspaceView = Schema.Struct({
  ...Struct.omit(Workspace.fields, ["logoFileId"]),
  logoUrl: Schema.NullOr(Schema.String),
});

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
      {
        ...options,
        reactivityKeys: ["activities"],
        timeToLive: Duration.seconds(30),
      }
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

  it("refuses a schema that cannot decode the RPC result, except Void", () => {
    rpcQuery("v1/user-preferences/get", {
      // @ts-expect-error The wire sends no `theme`, so decoding would fail at runtime.
      schema: Schema.Struct({
        weekStartsOn: Weekday,
        clockFormat: ClockFormat,
        theme: Schema.String,
      }),
    });

    const discarded = rpcMutation(
      AppRpcClient.mutation("v1/workspace/create"),
      { schema: Schema.Void, reactivityKeys: ["workspaces"] }
    );

    expectTypeOf<
      AsyncResult.AsyncResult.Success<Atom.Type<typeof discarded>>
    >().toBeVoid();
  });

  it("decodes mutation responses", async () => {
    const call = vi.fn<FlatCall>(() => Effect.succeed(workspace));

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

    const mutation = rpcMutation(AppRpcClient.mutation("v1/workspace/create"), {
      schema: WorkspaceView,
      reactivityKeys: ["workspaces"],
      headers: { "x-test": "value" },
    });

    try {
      registry.mount(mutation);
      registry.set(mutation, {
        name: "Design",
        slug: workspace.slug,
        timeZone: workspace.timeZone,
      });

      const decoded = Schema.decodeSync(WorkspaceView)(workspace);

      await expect(
        Effect.runPromise(AtomRegistry.getResult(registry, mutation))
      ).resolves.toStrictEqual(decoded);
      expect(call).toHaveBeenCalledExactlyOnceWith(
        "v1/workspace/create",
        { name: "Design", slug: workspace.slug, timeZone: workspace.timeZone },
        { headers: { "x-test": "value" } }
      );
    } finally {
      registry.dispose();
    }
  });
});
