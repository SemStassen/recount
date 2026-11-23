import { SupportMessage } from "@recount/domain/support";
import {
  anyWorkspaceMember,
  TaggedCommand,
  TooManyRequestsError,
} from "@recount/kernel";

export const SendSupportMessageCommand = TaggedCommand(
  "support/SendSupportMessage",
  { message: SupportMessage },
  { access: anyWorkspaceMember, rejects: [TooManyRequestsError] }
);

export type SendSupportMessageCommand = typeof SendSupportMessageCommand.Type;
