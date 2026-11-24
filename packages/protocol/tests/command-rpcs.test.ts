import { describe, expect, it } from "@effect/vitest";
import { getCommandMetadata } from "@recount/kernel";

import { AppRpcs } from "#rpc/index.ts";

const commandRpcs = [...AppRpcs.requests.values()].flatMap((rpc) => {
  const metadata = getCommandMetadata(rpc.payloadSchema);

  if (metadata === undefined) {
    return [];
  }

  return [{ rpc, metadata }];
});

describe("Command RPCs", () => {
  it("exist", () => {
    expect(commandRpcs.length).toBeGreaterThan(0);
  });

  it.each(commandRpcs.map(({ rpc, metadata }) => [rpc._tag, rpc, metadata]))(
    "%s is named by its Command and declares exactly its errors",
    (_tag, rpc, metadata) => {
      expect(rpc._tag).toBe(metadata.tag);
      expect(rpc.errorSchema).toBe(metadata.error);
    }
  );
});
