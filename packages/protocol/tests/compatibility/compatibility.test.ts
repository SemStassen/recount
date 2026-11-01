import { describe, expect, it } from "@effect/vitest";
import { Schema } from "effect";

import { incompatibilities } from "./compatibility.ts";
import { Surface } from "./surface.ts";

interface RpcSchemas {
  readonly payload: Schema.Top;
  readonly success: Schema.Top;
  readonly error: Schema.Top;
  readonly middlewares?: ReadonlyArray<string>;
}

const surfaceOf = (rpcs: Readonly<Record<string, RpcSchemas>>): Surface =>
  Schema.decodeSync(Surface)({
    rpcs: Object.fromEntries(
      Object.entries(rpcs).map(([tag, rpc]) => [
        tag,
        {
          middlewares: rpc.middlewares ?? [],
          payload: Schema.toJsonSchemaDocument(rpc.payload),
          success: Schema.toJsonSchemaDocument(rpc.success),
          error: Schema.toJsonSchemaDocument(rpc.error),
        },
      ])
    ),
  });

const NotFound = Schema.TaggedStruct("NotFound", {});

const Conflict = Schema.TaggedStruct("Conflict", {});

const released = surfaceOf({
  "v1/thing/get": {
    payload: Schema.Struct({ id: Schema.String }),
    success: Schema.Struct({
      name: Schema.String,
      state: Schema.Literals(["open", "closed"]),
    }),
    error: NotFound,
    middlewares: ["Session"],
  },
});

const breaks = (current: Surface) => incompatibilities(released, current);

describe(incompatibilities, () => {
  it("accepts additive changes", () => {
    expect(
      breaks(
        surfaceOf({
          "v1/thing/get": {
            payload: Schema.Struct({
              id: Schema.String,
              include: Schema.optionalKey(Schema.Boolean),
            }),
            success: Schema.Struct({
              name: Schema.String,
              state: Schema.Literals(["open", "closed"]),
              summary: Schema.String,
            }),
            error: NotFound,
            middlewares: ["Session"],
          },
          "v1/thing/list": {
            payload: Schema.Void,
            success: Schema.Array(Schema.String),
            error: Schema.Never,
          },
        })
      )
    ).toStrictEqual([]);
  });

  it("finds a removed RPC", () => {
    expect(breaks(surfaceOf({}))).toStrictEqual(["v1/thing/get: removed"]);
  });

  it("finds a payload field that became required", () => {
    expect(
      breaks(
        surfaceOf({
          "v1/thing/get": {
            payload: Schema.Struct({ id: Schema.String, scope: Schema.String }),
            success: Schema.Struct({
              name: Schema.String,
              state: Schema.Literals(["open", "closed"]),
            }),
            error: NotFound,
            middlewares: ["Session"],
          },
        })
      )
    ).toStrictEqual([
      "v1/thing/get: payload no longer accepts what a released client sends",
    ]);
  });

  it("finds a success value that a released client cannot decode", () => {
    expect(
      breaks(
        surfaceOf({
          "v1/thing/get": {
            payload: Schema.Struct({ id: Schema.String }),
            success: Schema.Struct({
              name: Schema.String,
              state: Schema.Literals(["open", "closed", "archived"]),
            }),
            error: NotFound,
            middlewares: ["Session"],
          },
        })
      )
    ).toStrictEqual([
      "v1/thing/get: success no longer decodes with a released client's schema",
    ]);
  });

  it("finds a new error that a released client cannot decode", () => {
    expect(
      breaks(
        surfaceOf({
          "v1/thing/get": {
            payload: Schema.Struct({ id: Schema.String }),
            success: Schema.Struct({
              name: Schema.String,
              state: Schema.Literals(["open", "closed"]),
            }),
            error: Schema.Union([NotFound, Conflict]),
            middlewares: ["Session"],
          },
        })
      )
    ).toStrictEqual([
      "v1/thing/get: error no longer decodes with a released client's schema",
    ]);
  });

  it("finds changed middlewares", () => {
    expect(
      breaks(
        surfaceOf({
          "v1/thing/get": {
            payload: Schema.Struct({ id: Schema.String }),
            success: Schema.Struct({
              name: Schema.String,
              state: Schema.Literals(["open", "closed"]),
            }),
            error: NotFound,
            middlewares: ["Session", "Workspace"],
          },
        })
      )
    ).toStrictEqual(["v1/thing/get: middlewares changed"]);
  });
});
