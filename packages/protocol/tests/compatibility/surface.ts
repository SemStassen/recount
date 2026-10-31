import { Schema } from "effect";

import { AppRpcs } from "#rpc/v1/index.ts";

/**
 * The JSON Schema keywords that the schemas of `v1` produce. A document with another keyword
 * does not decode, so a new kind of schema is looked at before it is called compatible.
 */
export interface SurfaceNode {
  readonly $ref?: string;
  readonly type?: string | ReadonlyArray<string>;
  readonly enum?: ReadonlyArray<string | number | boolean | null>;
  readonly anyOf?: ReadonlyArray<SurfaceNode>;
  readonly properties?: Readonly<Record<string, SurfaceNode>>;
  readonly required?: ReadonlyArray<string>;
  readonly additionalProperties?: boolean;
  readonly items?: SurfaceNode;
  readonly pattern?: string;
  readonly format?: string;
  readonly minLength?: number;
  readonly minimum?: number;
  readonly maximum?: number;
}

const SurfaceNode = Schema.Struct({
  $ref: Schema.optionalKey(Schema.String),
  type: Schema.optionalKey(
    Schema.Union([Schema.String, Schema.Array(Schema.String)])
  ),
  enum: Schema.optionalKey(
    Schema.Array(
      Schema.Union([Schema.String, Schema.Finite, Schema.Boolean, Schema.Null])
    )
  ),
  anyOf: Schema.optionalKey(
    Schema.Array(Schema.suspend((): Schema.Codec<SurfaceNode> => SurfaceNode))
  ),
  properties: Schema.optionalKey(
    Schema.Record(
      Schema.String,
      Schema.suspend((): Schema.Codec<SurfaceNode> => SurfaceNode)
    )
  ),
  required: Schema.optionalKey(Schema.Array(Schema.String)),
  additionalProperties: Schema.optionalKey(Schema.Boolean),
  items: Schema.optionalKey(
    Schema.suspend((): Schema.Codec<SurfaceNode> => SurfaceNode)
  ),
  pattern: Schema.optionalKey(Schema.String),
  format: Schema.optionalKey(Schema.String),
  minLength: Schema.optionalKey(Schema.Finite),
  minimum: Schema.optionalKey(Schema.Finite),
  maximum: Schema.optionalKey(Schema.Finite),
});

export const SurfaceDocument = Schema.Struct({
  dialect: Schema.Literal("draft-2020-12"),
  schema: SurfaceNode,
  definitions: Schema.Record(Schema.String, SurfaceNode),
});

export type SurfaceDocument = typeof SurfaceDocument.Type;

/** Everything a `v1` client and server agree on, as the schemas describe it on the wire. */
export const Surface = Schema.Struct({
  rpcs: Schema.Record(
    Schema.String,
    Schema.Struct({
      middlewares: Schema.Array(Schema.String),
      payload: SurfaceDocument,
      success: SurfaceDocument,
      error: SurfaceDocument,
    })
  ),
});

export type Surface = typeof Surface.Type;

export const decodeSurface = Schema.decodeUnknownSync(Surface, {
  onExcessProperty: "error",
});

export const makeSurface = (): Surface =>
  decodeSurface({
    rpcs: Object.fromEntries(
      [...AppRpcs.requests.values()]
        .toSorted((left, right) => left._tag.localeCompare(right._tag))
        .map((rpc) => [
          rpc._tag,
          {
            middlewares: [...rpc.middlewares]
              .map((middleware) => middleware.key)
              .toSorted(),
            payload: Schema.toJsonSchemaDocument(rpc.payloadSchema),
            success: Schema.toJsonSchemaDocument(rpc.successSchema),
            // A client decodes the errors of the RPC's middleware too.
            error: Schema.toJsonSchemaDocument(
              Schema.Union([
                rpc.errorSchema,
                ...[...rpc.middlewares].map((middleware) => middleware.error),
              ])
            ),
          },
        ])
    ),
  });
