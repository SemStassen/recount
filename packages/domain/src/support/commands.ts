import { anyWorkspaceMember, TaggedCommand } from "@recount/kernel";
import { Schema } from "effect";

export class TooManyRequestsError extends Schema.TaggedError<TooManyRequestsError>()(
  "support/TooManyRequestsError",
  {}
) {}

export const SendSupportMessageCommand = TaggedCommand(
  "support/SendSupportMessage",
  { message: Schema.NonEmptyString },
  { access: anyWorkspaceMember, rejects: [TooManyRequestsError] }
);

export type SendSupportMessageCommand = typeof SendSupportMessageCommand.Type;
