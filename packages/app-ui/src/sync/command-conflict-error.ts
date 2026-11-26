import { CommandId } from "@recount/kernel";
import { Schema } from "effect";

export class CommandConflictError extends Schema.TaggedError<CommandConflictError>()(
  "sync/CommandConflictError",
  { commandId: CommandId }
) {}
