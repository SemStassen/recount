import type { CommandsByTag, WorkspaceCommandSchema } from "@recount/kernel";
import { Array, Order, Schema } from "effect";

import * as file from "#file/action-commands";
import * as importing from "#import/action-commands";
import * as integration from "#integration/action-commands";
import * as workspaceInvitation from "#workspace-invitation/action-commands";
import * as workspaceMember from "#workspace-member/action-commands";

const actionCommands = {
  ...file,
  ...importing,
  ...integration,
  ...workspaceInvitation,
  ...workspaceMember,
} satisfies Record<
  string,
  WorkspaceCommandSchema & { readonly lane: "action" }
>;

export type ActionCommands = CommandsByTag<typeof actionCommands>;

export const ActionCommand = Schema.Union(
  Array.sortWith(
    Object.values(actionCommands),
    (command) => command.tag,
    Order.String
  )
);

export type ActionCommand = typeof ActionCommand.Type;
