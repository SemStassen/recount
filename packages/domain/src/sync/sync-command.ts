import { Schema } from "effect";

import {
  ArchiveActivityCommand,
  CreateActivityCommand,
  DeleteActivityCommand,
  UnarchiveActivityCommand,
  UpdateActivityCommand,
} from "#activity";
import { SetHourlyRateCommand, UpdateBillingSettingsCommand } from "#billing";
import { SetProjectBudgetCommand } from "#budget";
import {
  ArchiveClientCommand,
  CreateClientCommand,
  DeleteClientCommand,
  UnarchiveClientCommand,
  UpdateClientCommand,
} from "#client";
import { LinkClientCommand, LinkProjectCommand } from "#connector";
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
 * The Workspace Commands a client may queue while offline and, later, apply locally. Every
 * Workspace Command is logged; the others, such as invitations and imports, need the server.
 */
export const SyncCommand = Schema.Union([
  CreateActivityCommand,
  UpdateActivityCommand,
  ArchiveActivityCommand,
  UnarchiveActivityCommand,
  DeleteActivityCommand,
  SetHourlyRateCommand,
  UpdateBillingSettingsCommand,
  SetProjectBudgetCommand,
  CreateClientCommand,
  UpdateClientCommand,
  ArchiveClientCommand,
  UnarchiveClientCommand,
  DeleteClientCommand,
  LinkClientCommand,
  LinkProjectCommand,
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
