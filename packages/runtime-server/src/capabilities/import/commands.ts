import {
  ClientId,
  ExternalClientId,
  ExternalProjectId,
  IntegrationId,
  requiresPermission,
  TaggedCommand,
} from "@recount/kernel";
import { Schema } from "effect";

import { ImportSourceCredentials } from "#capabilities/connector";
import { IntegrationNotFoundError } from "#capabilities/integration";

export const ImportAllProjectsCommand = TaggedCommand(
  "import/ImportAllProjects",
  { id: IntegrationId },
  {
    access: requiresPermission("manageImports"),
    rejects: [IntegrationNotFoundError],
  }
);

export type ImportAllProjectsCommand = typeof ImportAllProjectsCommand.Type;

/** How an external client becomes a Client: a new Client, or a link to an existing one. */
export const ClientImport = Schema.Union([
  Schema.TaggedStruct("Create", {}),
  Schema.TaggedStruct("Link", { clientId: ClientId }),
]).pipe(Schema.toTaggedUnion("_tag"));

/** The external projects an Import copies, and how each of their external clients becomes a Client. */
export const ImportSelection = Schema.Struct({
  externalProjectIds: Schema.Array(ExternalProjectId),
  clients: Schema.Record(ExternalClientId, ClientImport),
});

export type ImportSelection = typeof ImportSelection.Type;

export const ApplyImportCommand = TaggedCommand(
  "import/ApplyImport",
  { credentials: ImportSourceCredentials, ...ImportSelection.fields },
  { access: requiresPermission("manageImports"), rejects: [] }
);

export type ApplyImportCommand = typeof ApplyImportCommand.Type;
