import {
  ClientId,
  ExternalClientId,
  ExternalProjectId,
  IntegrationId,
} from "@recount/kernel";
import { Schema } from "effect";

import { ImportSourceCredentials } from "#capabilities/connections";

export const ImportIntegrationProjectsCommand = Schema.Struct({
  id: IntegrationId,
});

export type ImportIntegrationProjectsCommand =
  typeof ImportIntegrationProjectsCommand.Type;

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

export const ApplyImportCommand = Schema.Struct({
  credentials: ImportSourceCredentials,
  ...ImportSelection.fields,
});

export type ApplyImportCommand = typeof ApplyImportCommand.Type;
