import {
  ProviderCredentialsRejectedError,
  ImportSourceCredentials,
} from "@recount/domain/connector";
import { ImportSelection } from "@recount/domain/import";
import { IntegrationNotFoundError } from "@recount/domain/integration";
import {
  IntegrationId,
  workspaceMembersWith,
  TaggedCommand,
} from "@recount/kernel";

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
    rejects: [ProviderCredentialsRejectedError],
  }
);

export type ApplyImportCommand = typeof ApplyImportCommand.Type;
