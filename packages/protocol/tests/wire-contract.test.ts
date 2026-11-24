import { describe, expect, it } from "@effect/vitest";
import { WorkspaceCommand } from "@recount/domain/sync";
import { Schema } from "effect";

import { AppRpcs } from "#rpc/index.ts";

const rpcs = [...AppRpcs.requests.values()].toSorted((a, b) =>
  a._tag.localeCompare(b._tag)
);

const commands = WorkspaceCommand.members.toSorted((a, b) =>
  a.tag.localeCompare(b.tag)
);

// `sync/push` sends each Command's result as JSON, so its shape is a contract of its own.
const CommandResults = Schema.Struct(
  Object.fromEntries(commands.map((command) => [command.tag, command.success]))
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

describe("wire contract", () => {
  it("matches the committed snapshot", async () => {
    const snapshot = {
      wire: Schema.toJsonSchemaDocument(WireContract),
      rules: Schema.toJsonSchemaDocument(Schema.toType(WireContract)),
      commandResults: {
        wire: Schema.toJsonSchemaDocument(CommandResults),
        rules: Schema.toJsonSchemaDocument(Schema.toType(CommandResults)),
      },
    };

    await expect(`${JSON.stringify(snapshot, null, 2)}\n`).toMatchFileSnapshot(
      "./wire-contract.snapshot.json"
    );
  });
});
