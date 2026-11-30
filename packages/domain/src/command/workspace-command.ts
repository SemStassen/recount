import { IdempotencyKey, generateUuid } from "@recount/kernel";
import type { CommandRejection } from "@recount/kernel";
import { Schema } from "effect";

import { ActionCommand } from "./action-command.ts";
import { SyncCommand } from "./sync-command.ts";

/** Every registered Workspace Command of both lanes. */
export const WorkspaceCommand = Schema.Union([
  ...SyncCommand.members,
  ...ActionCommand.members,
]).pipe(Schema.toTaggedUnion("_tag"));

export type WorkspaceCommand = typeof WorkspaceCommand.Type;

/** Tells a Sync Command by its tag alone, because the Command was already decoded. */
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

/** The schema of every registered Workspace Command, under its tag. */
export const workspaceCommandsByTag = indexByTag(WorkspaceCommand.members);

export type WorkspaceCommands = typeof workspaceCommandsByTag;

export type CommandResultOf<Command extends WorkspaceCommand> =
  WorkspaceCommands[Command["_tag"]]["success"]["Type"];

export type CommandRejectionOf<Command extends WorkspaceCommand> =
  CommandRejection<WorkspaceCommands[Command["_tag"]]>;

/**
 * The envelope that carries a Command with a client-generated idempotency key. Whoever delivers
 * the request makes its envelope once, so every retry carries the same `idempotencyKey`.
 */
export const commandEnvelopeOf = <Command extends Schema.Top>(
  command: Command
) =>
  Schema.Struct({
    idempotencyKey: IdempotencyKey,
    command,
  });

/** A Workspace Command of either lane with its request idempotency key. */
export const CommandEnvelope = commandEnvelopeOf(WorkspaceCommand);

export type CommandEnvelope = typeof CommandEnvelope.Type;

export type CommandEnvelopeOf<Command extends WorkspaceCommand> = Omit<
  CommandEnvelope,
  "command"
> & { readonly command: Command };

export const makeCommandEnvelope = <Command extends WorkspaceCommand>(
  command: Command
): CommandEnvelopeOf<Command> => ({
  idempotencyKey: IdempotencyKey.make(generateUuid()),
  command,
});
