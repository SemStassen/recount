import { SupportMessage } from "@recount/domain/support";
import { anyWorkspaceMember, TaggedCommand } from "@recount/kernel";

export const SendSupportMessageCommand = TaggedCommand(
  "support/SendSupportMessage",
  { message: SupportMessage },
  { access: anyWorkspaceMember, rejects: [] }
);

export type SendSupportMessageCommand = typeof SendSupportMessageCommand.Type;
