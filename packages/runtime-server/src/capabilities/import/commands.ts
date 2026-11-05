import { CreateClientCommand } from "@recount/domain/client";
import { CreateProjectCommand } from "@recount/domain/project";
import {
  ClientId,
  ExternalClientId,
  ExternalProjectId,
  IntegrationId,
  membersWith,
  TaggedComposition,
} from "@recount/kernel";
import { Schema } from "effect";

import {
  ImportSourceCredentials,
  LinkClientCommand,
  LinkProjectCommand,
} from "#capabilities/connector";
import { IntegrationNotFoundError } from "#capabilities/integration";

// Both Imports run the same Commands to copy external records.
const importParts = [
  CreateClientCommand,
  LinkClientCommand,
  CreateProjectCommand,
  LinkProjectCommand,
] as const;

export const ImportAllProjectsCommand = TaggedComposition(
  "import/ImportAllProjects",
  { id: IntegrationId },
  {
    access: membersWith("manageImports"),
    parts: importParts,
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

export const ApplyImportCommand = TaggedComposition(
  "import/ApplyImport",
  { credentials: ImportSourceCredentials, ...ImportSelection.fields },
  {
    access: membersWith("manageImports"),
    parts: importParts,
    rejects: [],
  }
);

export type ApplyImportCommand = typeof ApplyImportCommand.Type;
