import type { UserCommandSchema } from "@recount/kernel";

import * as identity from "#identity/user-commands";
import * as workspaceInvitation from "#workspace-invitation/user-commands";
import * as workspace from "#workspace/user-commands";

const userCommands = {
  ...identity,
  ...workspace,
  ...workspaceInvitation,
} satisfies Record<string, UserCommandSchema>;

type RegisteredUserCommands = typeof userCommands;

export type UserCommands = {
  readonly [
    Name in keyof RegisteredUserCommands as RegisteredUserCommands[Name]["tag"]
  ]: RegisteredUserCommands[Name];
};

export type UserCommand = UserCommands[keyof UserCommands]["Type"];
