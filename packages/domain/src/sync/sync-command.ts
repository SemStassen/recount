import type { CommandRejection } from "@recount/kernel";
import { commandEnvelope } from "@recount/sync/contract";
import { Schema } from "effect";

import { activitySyncCommands } from "#activity";
import { billingSyncCommands } from "#billing";
import { budgetSyncCommands } from "#budget";
import { clientSyncCommands } from "#client";
import { connectorSyncCommands } from "#connector";
import { projectSyncCommands } from "#project";
import { spendSyncCommands } from "#spend";
import { timeEntrySyncCommands } from "#time-entry";
import { workspaceSyncCommands } from "#workspace";
import { workspaceMemberSyncCommands } from "#workspace-member";

/**
 * The Commands that a client pushes. Server-only Commands, such as invitations, imports, files and
 * Workspace creation, keep their own RPCs, because a client never queues them offline.
 */
export const SyncCommand = Schema.Union([
  ...activitySyncCommands,
  ...billingSyncCommands,
  ...budgetSyncCommands,
  ...clientSyncCommands,
  ...connectorSyncCommands,
  ...projectSyncCommands,
  ...spendSyncCommands,
  ...timeEntrySyncCommands,
  ...workspaceSyncCommands,
  ...workspaceMemberSyncCommands,
]).pipe(Schema.toTaggedUnion("_tag"));

export type SyncCommand = typeof SyncCommand.Type;

export type SyncCommandRejectionByTag = {
  readonly [Tag in keyof typeof SyncCommand.cases]: CommandRejection<
    (typeof SyncCommand.cases)[Tag]
  >;
};

export type SyncCommandRejection<Command extends SyncCommand> =
  SyncCommandRejectionByTag[Command["_tag"]];

/** Wraps a Sync Command with its `commandId` for delivery; the Command Log stores `command` with `commandId` as a column. */
export const SyncCommandEnvelope = commandEnvelope(SyncCommand);

export type SyncCommandEnvelope = typeof SyncCommandEnvelope.Type;
