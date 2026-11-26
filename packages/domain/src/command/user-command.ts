import type { CommandsByTag, UserCommandSchema } from "@recount/kernel";

import * as identity from "#identity/user-commands";
import * as workspaceInvitation from "#workspace-invitation/user-commands";
import * as workspace from "#workspace/user-commands";

const userCommands = {
  ...identity,
  ...workspace,
  ...workspaceInvitation,
} satisfies Record<string, UserCommandSchema>;

export type UserCommands = CommandsByTag<typeof userCommands>;

export type UserCommand = UserCommands[keyof UserCommands]["Type"];
