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
} from "#capabilities/connector";
import { IntegrationNotFoundError } from "#capabilities/integration";

// Each Import also needs the permissions of the Commands it dispatches.
export const ApplyIntegrationImportCommand = TaggedCommand(
  "import/ApplyIntegrationImport",
  { id: IntegrationId },
  {
    access: workspaceMembersWith("manageImports", "manageProjects"),
    rejects: [IntegrationNotFoundError],
  }
);

export type ApplyIntegrationImportCommand =
  typeof ApplyIntegrationImportCommand.Type;

export const ClientImport = Schema.Union([
  Schema.TaggedStruct("Create", {}),
  Schema.TaggedStruct("Link", { clientId: ClientId }),
]).pipe(Schema.toTaggedUnion("_tag"));

export const ImportSelection = Schema.Struct({
  externalProjectIds: Schema.Array(ExternalProjectId),
  clients: Schema.Record(ExternalClientId, ClientImport),
});

export type ImportSelection = typeof ImportSelection.Type;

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
