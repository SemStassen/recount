import { IdempotencyKey, generateUuid } from "@recount/kernel";
import type { CommandRejection } from "@recount/kernel";
import { Schema } from "effect";

import { ServerOnlyCommand } from "./server-only-command.ts";
import { SyncCommand } from "./sync-command.ts";

export const WorkspaceCommand = Schema.Union([
  ...SyncCommand.members,
  ...ServerOnlyCommand.members,
]).pipe(Schema.toTaggedUnion("_tag"));

export type WorkspaceCommand = typeof WorkspaceCommand.Type;

export const isSyncCommand = WorkspaceCommand.isAnyOf(
  SyncCommand.members.map(({ tag }) => tag)
);

function indexByTag<Member extends { readonly tag: string }>(
  members: ReadonlyArray<Member>
): { readonly [M in Member as M["tag"]]: M };
function indexByTag(
  members: ReadonlyArray<{ readonly tag: string }>
): Readonly<Record<string, { readonly tag: string }>> {
  return Object.fromEntries(members.map((member) => [member.tag, member]));
}

export const workspaceCommandsByTag = indexByTag(WorkspaceCommand.members);

type WorkspaceCommands = typeof workspaceCommandsByTag;

export type CommandResultOf<Command extends WorkspaceCommand> =
  WorkspaceCommands[Command["_tag"]]["success"]["Type"];

export type CommandRejectionOf<Command extends WorkspaceCommand> =
  CommandRejection<WorkspaceCommands[Command["_tag"]]>;

export const commandEnvelopeOf = <Command extends Schema.Top>(
  command: Command
) =>
  Schema.Struct({
    idempotencyKey: IdempotencyKey,
    command,
  });

export interface CommandEnvelopeOf<Command extends WorkspaceCommand> {
  readonly idempotencyKey: IdempotencyKey;
  readonly command: Command;
}

export const makeCommandEnvelope = <Command extends WorkspaceCommand>(
  command: Command
): CommandEnvelopeOf<Command> => ({
  idempotencyKey: IdempotencyKey.make(generateUuid()),
  command,
});
