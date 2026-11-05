import { CreateClientCommand } from "@recount/domain/client";
import { CreateProjectCommand } from "@recount/domain/project";
import {
  ClientId,
  ExternalClientId,
  ExternalProjectId,
  IntegrationId,
  membersWith,
  TaggedCommand,
} from "@recount/kernel";
import { Schema } from "effect";

import { ImportSourceCredentials } from "#capabilities/connector";
import { IntegrationNotFoundError } from "#capabilities/integration";

// An Import dispatches these Commands, so it needs their permissions as well as its own.
const importAccess = membersWith(
  "manageImports",
  ...CreateProjectCommand.access.permissions,
  ...CreateClientCommand.access.permissions
);

export const ImportAllProjectsCommand = TaggedCommand(
  "import/ImportAllProjects",
  { id: IntegrationId },
  {
    access: importAccess,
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
  { access: importAccess, rejects: [] }
);

export type ApplyImportCommand = typeof ApplyImportCommand.Type;
