import { describe, expect, it } from "@effect/vitest";
import { Schema, SchemaAST } from "effect";

import { AppRpcs } from "#rpc/v1/index.ts";

const rpcs = [...AppRpcs.requests.values()].toSorted((a, b) =>
  a._tag.localeCompare(b._tag)
);

const WireContract = Schema.Struct(
  Object.fromEntries(
    rpcs.map((rpc) => [
      rpc._tag,
      Schema.Struct({
        payload: rpc.payloadSchema,
        success: rpc.successSchema,
        // Middleware failures reach the client on the same channel as the RPC's own errors.
        error: Schema.Union([
          rpc.errorSchema,
          ...[...rpc.middlewares].map((middleware) => middleware.error),
        ]),
      }),
    ])
  )
);

/** The response field names, so a new entity field shows as one line naming each RPC it reaches. */
const responseFields = (ast: SchemaAST.AST): ReadonlyArray<string> => {
  if (SchemaAST.isObjects(ast)) {
    return ast.propertySignatures.map(({ name }) => String(name));
  }

  if (SchemaAST.isArrays(ast)) {
    return ast.rest.flatMap(responseFields);
  }

  if (SchemaAST.isUnion(ast)) {
    return [...new Set(ast.types.flatMap(responseFields))];
  }

  return [];
};

describe("v1 wire contract", () => {
  it("matches the committed snapshot", async () => {
    const snapshot = {
      fields: Object.fromEntries(
        rpcs.map((rpc) => [
          rpc._tag,
          responseFields(Schema.toType(rpc.successSchema).ast).join(" "),
        ])
      ),
      wire: Schema.toJsonSchemaDocument(WireContract),
      rules: Schema.toJsonSchemaDocument(Schema.toType(WireContract)),
    };

    await expect(`${JSON.stringify(snapshot, null, 2)}\n`).toMatchFileSnapshot(
      "./wire-contract.snapshot.json"
    );
  });
});
