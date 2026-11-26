import { CommandId, generateUuid } from "@recount/kernel";
import type { CommandRejection } from "@recount/kernel";
import { Effect, Schema } from "effect";

import { activitySyncCommands } from "#activity";
import { billingSyncCommands } from "#billing";
import { budgetSyncCommands } from "#budget";
import { clientSyncCommands } from "#client";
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

const isRejectionByTag = new Map<
  string,
  (error: SyncCommandRejection<SyncCommand>) => boolean
>(
  Object.entries(SyncCommand.cases).map(([tag, command]) => [
    tag,
    Schema.is(command.error),
  ])
);

export const isDeclaredSyncCommandRejection = <Command extends SyncCommand>(
  command: Command,
  error: SyncCommandRejection<SyncCommand>
): error is SyncCommandRejection<Command> =>
  isRejectionByTag.get(command._tag)?.(error) ?? false;

/** Wraps a Sync Command with its `commandId` for delivery; the Command Log stores `command` with `commandId` as a column. */
export const SyncCommandEnvelope = Schema.Struct({
  commandId: CommandId.pipe(
    Schema.withConstructorDefault(
      Effect.sync(() => CommandId.make(generateUuid()))
    )
  ),
  command: SyncCommand,
});

export type SyncCommandEnvelope = typeof SyncCommandEnvelope.Type;
