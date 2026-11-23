import { anyWorkspaceMember, TaggedCommand } from "@recount/kernel";
import { Schema } from "effect";

export const SendSupportMessageCommand = TaggedCommand(
  "support/SendSupportMessage",
  { message: Schema.NonEmptyString },
  { access: anyWorkspaceMember, rejects: [] }
);

export type SendSupportMessageCommand = typeof SendSupportMessageCommand.Type;
