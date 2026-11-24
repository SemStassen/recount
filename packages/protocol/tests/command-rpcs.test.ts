import { describe, expect, it } from "@effect/vitest";

import { AppRpcs } from "#rpc/index.ts";

// A Command carries its `tag` and `error`, so an RPC whose payload has both submits a Command.
const commandRpcs = [...AppRpcs.requests.values()].flatMap((rpc) => {
  const command = rpc.payloadSchema;

  if (!("tag" in command) || !("error" in command)) {
    return [];
  }

  return [{ rpc, command }];
});

describe("Command RPCs", () => {
  it("exist", () => {
    expect(commandRpcs.length).toBeGreaterThan(0);
  });

  it.each(commandRpcs.map(({ rpc, command }) => [rpc._tag, rpc, command]))(
    "%s is named by its Command and declares exactly its errors",
    (_tag, rpc, command) => {
      expect(rpc._tag).toBe(command.tag);
      expect(rpc.errorSchema).toBe(command.error);
    }
  );
});
