import { AuthorizationError } from "@recount/kernel";
import { Schema } from "effect";

import {
  ActivityInUseError,
  ActivityNotFoundError,
  ArchiveActivityCommand,
  CreateActivityCommand,
  DeleteActivityCommand,
  UnarchiveActivityCommand,
  UpdateActivityCommand,
} from "#activity";
import { SetHourlyRateCommand, UpdateBillingSettingsCommand } from "#billing";
import {
  ArchiveClientCommand,
  ClientInUseError,
  ClientNotFoundError,
  CreateClientCommand,
  DeleteClientCommand,
  UnarchiveClientCommand,
  UpdateClientCommand,
} from "#client";
import { SaveProjectSettingsCommand } from "#compositions";
import {
  ArchiveProjectCommand,
  ClientNotAssignableError,
  CreateProjectCommand,
  DeleteProjectCommand,
  ProjectInUseError,
  ProjectNotFoundError,
  UnarchiveProjectCommand,
  UpdateProjectCommand,
} from "#project";
import {
  ActivityNotAssignableError,
  CompletedTimeEntryExpectedError,
  CreateCompletedTimeEntryCommand,
  DeleteTimeEntryCommand,
  InvalidTimeEntryIntervalError,
  NoActiveTimerError,
  ProjectNotAssignableError,
  StartTimerCommand,
  StopTimerCommand,
  TimeEntryNotFoundError,
  TimerAlreadyRunningError,
  TimerExpectedError,
  UpdateCompletedTimeEntryCommand,
} from "#time-tracking";
import { UpdateWorkspaceCommand, WorkspaceNotFoundError } from "#workspace";
import {
  UpdateSelfWorkspaceMemberCommand,
  WorkspaceMemberNotFoundError,
} from "#workspace-member";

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

/** The failures of a pushed Command that the client can show or recover from. */
export const WorkspaceCommandError = Schema.Union([
  AuthorizationError,
  ActivityInUseError,
  ActivityNotFoundError,
  ClientInUseError,
  ClientNotFoundError,
  ClientNotAssignableError,
  ProjectInUseError,
  ProjectNotFoundError,
  ActivityNotAssignableError,
  CompletedTimeEntryExpectedError,
  InvalidTimeEntryIntervalError,
  NoActiveTimerError,
  ProjectNotAssignableError,
  TimeEntryNotFoundError,
  TimerAlreadyRunningError,
  TimerExpectedError,
  WorkspaceNotFoundError,
  WorkspaceMemberNotFoundError,
]);

export type WorkspaceCommandError = typeof WorkspaceCommandError.Type;
