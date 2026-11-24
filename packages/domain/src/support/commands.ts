import {
  anyWorkspaceMember,
  TaggedCommand,
  TooManyRequestsError,
} from "@recount/kernel";

import { SupportMessage } from "./support-message.ts";

export const SendSupportMessageCommand = TaggedCommand(
  "support/SendSupportMessage",
  { message: SupportMessage },
  { access: anyWorkspaceMember, rejects: [TooManyRequestsError] }
);

export type SendSupportMessageCommand = typeof SendSupportMessageCommand.Type;
