import { commandEnvelope } from "@recount/kernel";
import { Schema } from "effect";

import { CreateFileCommand } from "#file";
import { ApplyImportCommand, ApplyIntegrationImportCommand } from "#import";
import {
  ConnectIntegrationCommand,
  DisconnectIntegrationCommand,
} from "#integration";
import { SendSupportMessageCommand } from "#support";
import {
  ResendWorkspaceInvitationCommand,
  RevokeWorkspaceInvitationCommand,
  SendWorkspaceInvitationCommand,
} from "#workspace-invitation";
import {
  ChangeWorkspaceMemberRoleCommand,
  LeaveWorkspaceCommand,
  SuspendWorkspaceMemberCommand,
} from "#workspace-member";

import { SyncCommand } from "./sync-command.ts";

/** Every Command run in a Workspace. Each one is delivered in an envelope and logged. */
export const WorkspaceCommand = Schema.Union([
  ...SyncCommand.members,
  CreateFileCommand,
  ApplyIntegrationImportCommand,
  ApplyImportCommand,
  ConnectIntegrationCommand,
  DisconnectIntegrationCommand,
  SendSupportMessageCommand,
  SendWorkspaceInvitationCommand,
  ResendWorkspaceInvitationCommand,
  RevokeWorkspaceInvitationCommand,
  LeaveWorkspaceCommand,
  SuspendWorkspaceMemberCommand,
  ChangeWorkspaceMemberRoleCommand,
]).pipe(Schema.toTaggedUnion("_tag"));

export type WorkspaceCommand = typeof WorkspaceCommand.Type;

/** A Workspace Command as it is delivered and logged. */
export const WorkspaceCommandEnvelope = commandEnvelope(WorkspaceCommand);

export type WorkspaceCommandEnvelope = typeof WorkspaceCommandEnvelope.Type;

type WorkspaceCommandSchemaOf<Command extends WorkspaceCommand> =
  (typeof WorkspaceCommand.cases)[Command["_tag"]];

export type WorkspaceCommandRejection<Command extends WorkspaceCommand> =
  WorkspaceCommandSchemaOf<Command>["error"]["Type"];
