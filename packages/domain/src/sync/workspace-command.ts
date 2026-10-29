import { AuthorizationError } from "@recount/kernel";
import { Schema } from "effect";

import {
  ArchiveActivityCommand,
  CreateActivityCommand,
  DeleteActivityCommand,
  UnarchiveActivityCommand,
  UpdateActivityCommand,
} from "#activity";
import { SetHourlyRateCommand, UpdateBillingSettingsCommand } from "#billing";
import {
  ArchiveClientCommand,
  CreateClientCommand,
  DeleteClientCommand,
  UnarchiveClientCommand,
  UpdateClientCommand,
} from "#client";
import { SaveProjectSettingsCommand } from "#compositions";
import {
  ArchiveProjectCommand,
  CreateProjectCommand,
  DeleteProjectCommand,
  UnarchiveProjectCommand,
  UpdateProjectCommand,
} from "#project";
import {
  CreateCompletedTimeEntryCommand,
  DeleteTimeEntryCommand,
  StartTimerCommand,
  StopTimerCommand,
  UpdateCompletedTimeEntryCommand,
} from "#time-tracking";
import { UpdateWorkspaceCommand } from "#workspace";
import { UpdateSelfWorkspaceMemberCommand } from "#workspace-member";

/**
 * The Commands that a client pushes. Server-only Commands, such as invitations, imports and
 * Workspace creation, keep their own RPCs, because a client never replays them.
 */
export const WorkspaceCommand = Schema.Union([
  CreateActivityCommand,
  UpdateActivityCommand,
  ArchiveActivityCommand,
  UnarchiveActivityCommand,
  DeleteActivityCommand,
  SetHourlyRateCommand,
  UpdateBillingSettingsCommand,
  CreateClientCommand,
  UpdateClientCommand,
  ArchiveClientCommand,
  UnarchiveClientCommand,
  DeleteClientCommand,
  CreateProjectCommand,
  UpdateProjectCommand,
  ArchiveProjectCommand,
  UnarchiveProjectCommand,
  DeleteProjectCommand,
  StartTimerCommand,
  StopTimerCommand,
  CreateCompletedTimeEntryCommand,
  UpdateCompletedTimeEntryCommand,
  DeleteTimeEntryCommand,
  UpdateWorkspaceCommand,
  UpdateSelfWorkspaceMemberCommand,
  SaveProjectSettingsCommand,
]).pipe(Schema.toTaggedUnion("_tag"));

export type WorkspaceCommand = typeof WorkspaceCommand.Type;

/**
 * The failures of a pushed Command that the client can show or recover from: the declared
 * rejections of every Workspace Command, plus authorization.
 */
type Rejection = (typeof WorkspaceCommand.members)[number]["rejects"][number];

const rejections = WorkspaceCommand.members.flatMap(
  (command): ReadonlyArray<Rejection> => command.rejects
);

export const WorkspaceCommandError = Schema.Union([
  AuthorizationError,
  ...new Set(rejections),
]);

export type WorkspaceCommandError = typeof WorkspaceCommandError.Type;
