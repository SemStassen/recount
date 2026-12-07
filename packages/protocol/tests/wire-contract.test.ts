import { describe, expect, it } from "@effect/vitest";
import { SyncCommand } from "@recount/domain/command";
import { Schema } from "effect";

import { AppRpcs, McpRpcs } from "#rpc/index.ts";

type RegisteredRpc =
  typeof AppRpcs.requests extends ReadonlyMap<string, infer V> ? V : never;

const rpcs: ReadonlyArray<RegisteredRpc> = [
  ...AppRpcs.requests.values(),
].toSorted((a, b) => a._tag.localeCompare(b._tag));

const rpcsByGroup = new Map<string, Array<RegisteredRpc>>();

for (const rpc of rpcs) {
  const group = rpc._tag.split("/")[0] ?? rpc._tag;
  const existing = rpcsByGroup.get(group);

  if (existing === undefined) {
    rpcsByGroup.set(group, [rpc]);
  } else {
    existing.push(rpc);
  }
}

const groups = [...rpcsByGroup.entries()].toSorted(([left], [right]) =>
  left.localeCompare(right)
);

const syncResultsSnapshotPath = "./snapshots/sync-results.snapshot.json";

const mcpDoorSnapshotPath = "./snapshots/mcp-door.snapshot.json";

// Middleware failures reach the client on the same channel as the RPC's own errors.
const wireErrorOf = (
  errorSchema: Schema.Top,
  middlewares: Iterable<{ readonly error: Schema.Top }>
) =>
  Schema.Union([
    errorSchema,
    ...[...middlewares].map((middleware) => middleware.error),
  ]);

const committedSnapshots = Object.keys(
  import.meta.glob("./snapshots/*.snapshot.json")
).toSorted();

describe("wire contract", () => {
  it("has no stale snapshot files for removed or renamed RPC groups", () => {
    const expectedFiles = [
      ...groups.map(([group]) => `./snapshots/${group}.snapshot.json`),
      syncResultsSnapshotPath,
      mcpDoorSnapshotPath,
    ].toSorted();

    expect(committedSnapshots).toStrictEqual(expectedFiles);
  });

  it.each(groups)("matches committed snapshot for %s", async (group, items) => {
    const GroupContract = Schema.Struct(
      Object.fromEntries(
        items.map((rpc) => [
          rpc._tag,
          Schema.Struct({
            payload: rpc.payloadSchema,
            success: rpc.successSchema,
            error: wireErrorOf(rpc.errorSchema, rpc.middlewares),
          }),
        ])
      )
    );

    const snapshot = {
      wire: Schema.toJsonSchemaDocument(GroupContract),
      rules: Schema.toJsonSchemaDocument(Schema.toType(GroupContract)),
    };

    await expect(`${JSON.stringify(snapshot, null, 2)}\n`).toMatchFileSnapshot(
      `./snapshots/${group}.snapshot.json`
    );
  });

  it("matches committed snapshot for Sync Command results", async () => {
    const SyncResultsContract = Schema.Struct(
      Object.fromEntries(
        [...SyncCommand.members]
          .toSorted((left, right) => left.tag.localeCompare(right.tag))
          .map((command) => [command.tag, command.success])
      )
    );

    const snapshot = {
      wire: Schema.toJsonSchemaDocument(SyncResultsContract),
      rules: Schema.toJsonSchemaDocument(Schema.toType(SyncResultsContract)),
    };

    await expect(`${JSON.stringify(snapshot, null, 2)}\n`).toMatchFileSnapshot(
      syncResultsSnapshotPath
    );
  });

  it("serves the RPCs of the app door with the same payloads and successes on the mcp door", () => {
    const mcpRpcs = [...McpRpcs.requests.values()];

    expect(
      mcpRpcs.map((rpc) => rpc._tag).toSorted((a, b) => a.localeCompare(b))
    ).toStrictEqual(rpcs.map((rpc) => rpc._tag));

    for (const rpc of mcpRpcs) {
      const appRpc = AppRpcs.requests.get(rpc._tag);

      expect(rpc.payloadSchema).toBe(appRpc?.payloadSchema);
      expect(rpc.successSchema).toBe(appRpc?.successSchema);
    }
  });

  it("matches committed snapshot for the errors of the mcp door", async () => {
    const McpDoorErrors = Schema.Struct(
      Object.fromEntries(
        [...McpRpcs.requests.values()]
          .toSorted((left, right) => left._tag.localeCompare(right._tag))
          .map((rpc) => [
            rpc._tag,
            wireErrorOf(rpc.errorSchema, rpc.middlewares),
          ])
      )
    );

    const snapshot = {
      wire: Schema.toJsonSchemaDocument(McpDoorErrors),
      rules: Schema.toJsonSchemaDocument(Schema.toType(McpDoorErrors)),
    };

    await expect(`${JSON.stringify(snapshot, null, 2)}\n`).toMatchFileSnapshot(
      mcpDoorSnapshotPath
    );
  });
});
