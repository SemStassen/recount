import type { CommandId, WorkspaceMemberId } from "@recount/kernel";
import { Context } from "effect";
import type { Effect, Option, Schema } from "effect";

export interface LoggedCommand {
  readonly workspaceMemberId: WorkspaceMemberId;
  readonly tag: string;
  readonly command: Schema.Json;
}

interface CommandLogShape {
  readonly find: (
    commandId: CommandId
  ) => Effect.Effect<Option.Option<LoggedCommand>>;
  readonly append: (entry: {
    readonly commandId: CommandId;
    readonly workspaceMemberId: WorkspaceMemberId;
    readonly tag: string;
    readonly command: Schema.Json;
  }) => Effect.Effect<boolean>;
}

export class CommandLog extends Context.Service<CommandLog, CommandLogShape>()(
  "@recount/sync/CommandLog"
) {}
