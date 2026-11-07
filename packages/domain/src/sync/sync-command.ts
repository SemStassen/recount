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
import {
  ArchiveProjectCommand,
  CreateProjectCommand,
  DeleteProjectCommand,
  UnarchiveProjectCommand,
  UpdateProjectCommand,
} from "#project";
import {
  CreateCompletedTimeEntryCommand,
  CreateCompletedTimeEntryForMemberCommand,
  DeleteTimeEntryCommand,
  StartTimerCommand,
  StopTimerCommand,
  UpdateCompletedTimeEntryCommand,
} from "#time-tracking";
import { UpdateWorkspaceCommand } from "#workspace";
import { UpdateSelfWorkspaceMemberCommand } from "#workspace-member";

/**
 * The Commands that a client pushes. Server-only Commands, such as invitations, imports and
 * Workspace creation, keep their own RPCs, because a client never applies them locally.
 */
export const SyncCommand = Schema.Union([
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
  CreateCompletedTimeEntryForMemberCommand,
  UpdateCompletedTimeEntryCommand,
  DeleteTimeEntryCommand,
  UpdateWorkspaceCommand,
  UpdateSelfWorkspaceMemberCommand,
]).pipe(Schema.toTaggedUnion("_tag"));

export type SyncCommand = typeof SyncCommand.Type;
