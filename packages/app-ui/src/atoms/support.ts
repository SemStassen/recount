import { SendSupportMessageCommand } from "@recount/domain/support";

import { commandMutation } from "#sync/command-mutation.ts";

export const sendSupportMessageMutation = commandMutation(
  SendSupportMessageCommand
);
