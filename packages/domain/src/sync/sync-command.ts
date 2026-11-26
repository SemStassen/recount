import { CommandId, generateUuid } from "@recount/kernel";
import type { CommandRejection, CommandSchema } from "@recount/kernel";
import { Array, Effect, Order, Schema } from "effect";

import * as activity from "#activity/sync-commands";
import * as billing from "#billing/sync-commands";
import * as budget from "#budget/sync-commands";
import * as client from "#client/sync-commands";
import * as project from "#project/sync-commands";
import * as spend from "#spend/sync-commands";
import * as timeEntry from "#time-entry/sync-commands";
import * as workspaceMember from "#workspace-member/sync-commands";
import * as workspace from "#workspace/sync-commands";

const syncCommands = {
  ...activity,
  ...billing,
  ...budget,
  ...client,
  ...project,
  ...spend,
  ...timeEntry,
  ...workspace,
  ...workspaceMember,
} satisfies Record<string, CommandSchema & { readonly lane: "sync" }>;

type RegisteredSyncCommands = typeof syncCommands;

export type SyncCommands = {
  readonly [
    Name in keyof RegisteredSyncCommands as RegisteredSyncCommands[Name]["tag"]
  ]: RegisteredSyncCommands[Name];
};

export type SyncCommandTag = keyof SyncCommands;

const syncCommandMembers = Array.sortWith(
  Object.values(syncCommands),
  (command) => command.tag,
  Order.String
);

export const SyncCommand = Schema.Union(syncCommandMembers);

export type SyncCommand = typeof SyncCommand.Type;

export type SyncCommandRejection<Command extends SyncCommand> =
  CommandRejection<SyncCommands[Command["_tag"]]>;

export type SyncCommandResult<Command extends SyncCommand> =
  SyncCommands[Command["_tag"]]["success"]["Type"];

const isRejectionByTag = new Map(
  syncCommandMembers.map(
    (command) => [command.tag, Schema.is(command.rejection)] as const
  )
);

export const isDeclaredSyncCommandRejection = <Command extends SyncCommand>(
  command: Command,
  error: unknown
): error is SyncCommandRejection<Command> =>
  isRejectionByTag.get(command._tag)?.(error) ?? false;

export const SyncCommandEnvelope = Schema.Struct({
  commandId: CommandId.pipe(
    Schema.withConstructorDefault(
      Effect.sync(() => CommandId.make(generateUuid()))
    )
  ),
  command: SyncCommand,
});

export type SyncCommandEnvelope = typeof SyncCommandEnvelope.Type;

export type SyncCommandEnvelopeOf<Command extends SyncCommand> = Omit<
  SyncCommandEnvelope,
  "command"
> & { readonly command: Command };
