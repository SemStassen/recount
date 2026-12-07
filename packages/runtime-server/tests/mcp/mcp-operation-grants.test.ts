import { describe, expect, it } from "@effect/vitest";
import {
  CreateTimeEntryCommand,
  UpdateTimeEntryCommand,
} from "@recount/domain/time-entry";
import {
  oauthGrantQueryRpcPermissions,
  oauthGrantSyncCommand,
} from "@recount/protocol/rpc/oauth-grant-access";
import { Option } from "effect";

import {
  mcpOperationNames,
  mcpOperations,
} from "../../src/mcp/mcp-operations.ts";
import type { McpOperationName } from "../../src/mcp/mcp-operations.ts";

const mcpReadOperationRpcs = [
  ["listProjects", "project/list"],
  ["listClients", "client/list"],
  ["listActivities", "activity/list"],
  ["listWorkspaceMembers", "workspace-member/list"],
  ["listTimeEntries", "time-entry/list"],
  ["listSpends", "spend/list"],
  ["listProjectBurns", "budget/list-project-burns"],
] as const satisfies ReadonlyArray<readonly [McpOperationName, string]>;

const mcpWriteOperationCommands = [
  ["createTimeEntry", CreateTimeEntryCommand],
  ["updateTimeEntry", UpdateTimeEntryCommand],
] as const satisfies ReadonlyArray<readonly [McpOperationName, unknown]>;

describe("MCP Operations and the grant table", () => {
  it("maps every MCP Operation to an RPC or a Sync Command", () => {
    expect(
      [...mcpReadOperationRpcs, ...mcpWriteOperationCommands]
        .map(([name]) => name)
        .toSorted()
    ).toStrictEqual(mcpOperationNames.toSorted());
  });

  it.each(mcpReadOperationRpcs)(
    "%s needs the permissions that the grant table lists for %s",
    (name, tag) => {
      expect(oauthGrantQueryRpcPermissions(tag)).toStrictEqual(
        Option.some(mcpOperations[name].permissions)
      );
    }
  );

  it.each(mcpWriteOperationCommands)(
    "%s pushes a Sync Command that the grant table lists",
    (name, command) => {
      expect(oauthGrantSyncCommand(command.tag)).toStrictEqual(
        Option.some(command)
      );
      expect(mcpOperations[name].permissions).toStrictEqual(
        command.access.permissions
      );
    }
  );
});
