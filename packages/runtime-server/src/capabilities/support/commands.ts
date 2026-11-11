import { anyMember, TaggedCommand } from "@recount/kernel";
import { Schema } from "effect";

export const SendSupportMessageCommand = TaggedCommand(
  "support/SendSupportMessage",
  { message: Schema.NonEmptyString },
  { access: anyMember, rejects: [] }
);

export type SendSupportMessageCommand = typeof SendSupportMessageCommand.Type;
