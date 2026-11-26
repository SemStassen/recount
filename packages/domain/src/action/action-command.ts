import type { CommandSchema } from "@recount/kernel";
import { Array, Order, Schema } from "effect";

import * as file from "#file/action-commands";
import * as importing from "#import/action-commands";
import * as integration from "#integration/action-commands";
import * as support from "#support/action-commands";
import * as workspaceInvitation from "#workspace-invitation/action-commands";
import * as workspaceMember from "#workspace-member/action-commands";

const actionCommands = {
  ...file,
  ...importing,
  ...integration,
  ...support,
  ...workspaceInvitation,
  ...workspaceMember,
} satisfies Record<string, CommandSchema & { readonly lane: "action" }>;

type RegisteredActionCommands = typeof actionCommands;

export type ActionCommands = {
  readonly [
    Name in keyof RegisteredActionCommands as RegisteredActionCommands[Name]["tag"]
  ]: RegisteredActionCommands[Name];
};

export const ActionCommand = Schema.Union(
  Array.sortWith(
    Object.values(actionCommands),
    (command) => command.tag,
    Order.String
  )
);

export type ActionCommand = typeof ActionCommand.Type;
