import {
  IntegrationId,
  workspaceMembersWith,
  TaggedCommand,
} from "@recount/kernel";

import { IntegrationNotFoundError } from "./integration-errors.ts";

export const DisconnectIntegrationCommand = TaggedCommand(
  "integration/DisconnectIntegration",
  { id: IntegrationId },
  {
    access: workspaceMembersWith("manageIntegrations"),
    rejects: [IntegrationNotFoundError],
  }
);

export type DisconnectIntegrationCommand =
  typeof DisconnectIntegrationCommand.Type;
