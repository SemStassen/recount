import { WorkspaceCommand, TooManyRequestsError } from "@recount/kernel";

import { SupportMessage } from "./support-message.ts";

export const SendSupportMessageCommand = WorkspaceCommand(
  "support/SendSupportMessage",
  { message: SupportMessage },
  { access: [], rejects: [TooManyRequestsError] }
);

export type SendSupportMessageCommand = typeof SendSupportMessageCommand.Type;
