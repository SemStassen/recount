import { CommandId, generateUuid } from "@recount/kernel";
import type { CommandRejection } from "@recount/kernel";
import { Effect, Schema } from "effect";

import { ActionCommand } from "#action";
import { SyncCommand } from "#sync";

/** Every registered Workspace Command of both lanes. */
export const CatalogueCommand = Schema.Union([
  ...SyncCommand.members,
  ...ActionCommand.members,
]);

export type CatalogueCommand = typeof CatalogueCommand.Type;

function indexByTag<Member extends { readonly tag: string }>(
  members: ReadonlyArray<Member>
): { readonly [M in Member as M["tag"]]: M };
function indexByTag(
  members: ReadonlyArray<{ readonly tag: string }>
): Readonly<Record<string, { readonly tag: string }>> {
  return Object.fromEntries(members.map((member) => [member.tag, member]));
}

/** The schema of every registered Workspace Command, under its tag. */
export const commandCatalogue = indexByTag(CatalogueCommand.members);

export type CommandCatalogue = typeof commandCatalogue;

export type CommandResult<Command extends CatalogueCommand> =
  CommandCatalogue[Command["_tag"]]["success"]["Type"];

export type CommandRejectionOf<Command extends CatalogueCommand> =
  CommandRejection<CommandCatalogue[Command["_tag"]]>;

/**
 * The envelope that carries a Command of `command`. Whoever delivers a Command makes its envelope
 * once, so every retry carries the same `commandId`.
 */
export const commandEnvelopeOf = <Command extends Schema.Top>(
  command: Command
) =>
  Schema.Struct({
    commandId: CommandId.pipe(
      Schema.withConstructorDefault(
        Effect.sync(() => CommandId.make(generateUuid()))
      )
    ),
    command,
  });

/** A Workspace Command of either lane as its client delivers it. */
export const CommandEnvelope = commandEnvelopeOf(CatalogueCommand);

export type CommandEnvelope = typeof CommandEnvelope.Type;

export type CommandEnvelopeOf<Command extends CatalogueCommand> = Omit<
  CommandEnvelope,
  "command"
> & { readonly command: Command };

export const makeCommandEnvelope = <Command extends CatalogueCommand>(
  command: Command
): CommandEnvelopeOf<Command> => ({
  ...CommandEnvelope.make({ command }),
  command,
});
