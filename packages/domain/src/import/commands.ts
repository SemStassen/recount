import {
  ClientId,
  ExternalClientId,
  ExternalProjectId,
  IntegrationId,
  workspaceMembersWith,
  TaggedCommand,
} from "@recount/kernel";
import { Schema } from "effect";

import {
  ImportSourceCredentials,
  ProviderCredentialsRejectedError,
} from "#connector";
import { IntegrationNotFoundError } from "#integration";

export const ClientImport = Schema.TaggedUnion({
  Create: {},
  Link: { clientId: ClientId },
});

export type ClientImport = typeof ClientImport.Type;

/** The external projects an Import copies, and how each of their external clients becomes a Client. */
export const ImportSelection = Schema.Struct({
  externalProjectIds: Schema.Array(ExternalProjectId),
  clients: Schema.Record(ExternalClientId, ClientImport),
});

export type ImportSelection = typeof ImportSelection.Type;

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
