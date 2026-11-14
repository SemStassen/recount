import { Schema } from "effect";

import {
  ArchiveActivityCommand,
  CreateActivityCommand,
  DeleteActivityCommand,
  UnarchiveActivityCommand,
  UpdateActivityCommand,
} from "#activity";
import {
  SetCostRateCommand,
  SetHourlyRateCommand,
  SetProjectBudgetCommand,
  UpdateBillingSettingsCommand,
} from "#billing";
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
  CreateSpendCommand,
  DeleteSpendCommand,
  UpdateSpendCommand,
} from "#spend";
import {
  CreateTimeEntryCommand,
  DeleteTimeEntryCommand,
  UpdateTimeEntryCommand,
} from "#time-entry";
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
  SetCostRateCommand,
  SetProjectBudgetCommand,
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
  CreateSpendCommand,
  UpdateSpendCommand,
  DeleteSpendCommand,
  CreateTimeEntryCommand,
  UpdateTimeEntryCommand,
  DeleteTimeEntryCommand,
  UpdateWorkspaceCommand,
  UpdateSelfWorkspaceMemberCommand,
]).pipe(Schema.toTaggedUnion("_tag"));

export type SyncCommand = typeof SyncCommand.Type;
