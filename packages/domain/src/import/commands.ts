import {
  IntegrationId,
  workspaceMembersWith,
  TaggedCommand,
} from "@recount/kernel";

import { ClientNotFoundError } from "#client";
import {
  ProviderCredentialsRejectedError,
  ImportSourceCredentials,
} from "#connector";
import { IntegrationNotFoundError } from "#integration";
import { ClientNotAssignableError } from "#project";

import { ImportClientChoiceMissingError } from "./import-errors.ts";
import { ImportSelection } from "./import-selection.ts";

// Each Import also needs the permissions of the Commands it dispatches.
export const ApplyIntegrationImportCommand = TaggedCommand(
  "import/ApplyIntegrationImport",
  { id: IntegrationId },
  {
    access: workspaceMembersWith("manageImports", "manageProjects"),
    rejects: [IntegrationNotFoundError, ProviderCredentialsRejectedError],
  }
);

export type ApplyIntegrationImportCommand =
  typeof ApplyIntegrationImportCommand.Type;

export const ApplyImportCommand = TaggedCommand(
  "import/ApplyImport",
  { credentials: ImportSourceCredentials, ...ImportSelection.fields },
  {
    access: workspaceMembersWith(
      "manageImports",
      "manageClients",
      "manageProjects"
    ),
    rejects: [
      ProviderCredentialsRejectedError,
      ImportClientChoiceMissingError,
      ClientNotFoundError,
      ClientNotAssignableError,
    ],
  }
);

export type ApplyImportCommand = typeof ApplyImportCommand.Type;
