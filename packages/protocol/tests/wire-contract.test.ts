import { describe, expect, it } from "@effect/vitest";
import { Schema } from "effect";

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

describe("v1 wire contract", () => {
  it("matches the committed snapshot", async () => {
    const snapshot = {
      wire: Schema.toJsonSchemaDocument(WireContract),
      rules: Schema.toJsonSchemaDocument(Schema.toType(WireContract)),
    };

    await expect(`${JSON.stringify(snapshot, null, 2)}\n`).toMatchFileSnapshot(
      "./wire-contract.snapshot.json"
    );
  });
});
