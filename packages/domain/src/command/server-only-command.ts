import type { CommandsByTag, WorkspaceCommandSchema } from "@recount/kernel";
import { Array, Order, Schema } from "effect";

import * as file from "#file/server-only-commands";
import * as importing from "#import/server-only-commands";
import * as integration from "#integration/server-only-commands";
import * as workspaceInvitation from "#workspace-invitation/server-only-commands";
import * as workspaceMember from "#workspace-member/server-only-commands";

const serverOnlyCommands = {
  ...file,
  ...importing,
  ...integration,
  ...workspaceInvitation,
  ...workspaceMember,
} satisfies Record<
  string,
  WorkspaceCommandSchema & { readonly lane: "server-only" }
>;

export type ServerOnlyCommands = CommandsByTag<typeof serverOnlyCommands>;

export const ServerOnlyCommand = Schema.Union(
  Array.sortWith(
    Object.values(serverOnlyCommands),
    (command) => command.tag,
    Order.String
  )
);

export type ServerOnlyCommand = typeof ServerOnlyCommand.Type;
