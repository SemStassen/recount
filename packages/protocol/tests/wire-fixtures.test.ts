import { describe, expect, it } from "@effect/vitest";
import { SyncCommand } from "@recount/domain/sync";
import { Schema } from "effect";

import { AppRpcs } from "#rpc/index.ts";

import fixtures from "./wire-fixtures.json" with { type: "json" };

// Each fixture sits on the edge of a custom check, such as a zero-length Time Entry, which JSON Schema cannot show.
const rpcs = [...AppRpcs.requests.values()];

const fixturesByTag = new Map<
  string,
  { readonly payload: unknown; readonly success: unknown }
>(Object.entries(fixtures));

describe("wire fixtures", () => {
  it("hold one fixture per RPC", () => {
    expect(Object.keys(fixtures).toSorted()).toStrictEqual(
      rpcs.map(({ _tag }) => _tag).toSorted()
    );
  });

  it("push every Sync Command", () => {
    expect(
      new Set(fixtures["sync/push"].payload.commands.map(({ _tag }) => _tag))
    ).toStrictEqual(new Set(Object.keys(SyncCommand.cases)));
  });

  it.each(rpcs.map((rpc) => [rpc._tag, rpc] as const))(
    "%s decodes and re-encodes its fixture",
    (_tag, rpc) => {
      const fixture = fixturesByTag.get(rpc._tag);

      for (const [schema, message] of [
        [rpc.payloadSchema, fixture?.payload],
        [rpc.successSchema, fixture?.success],
      ] as const) {
        const codec = Schema.toCodecJson(schema);

        expect(
          Schema.encodeUnknownSync(codec)(
            Schema.decodeUnknownSync(codec)(message)
          )
        ).toStrictEqual(message);
      }
    }
  );
});
