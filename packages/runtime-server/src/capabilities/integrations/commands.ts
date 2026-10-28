import { IntegrationProvider } from "@recount/domain/integrations";
import {
  ClientId,
  ExternalClientId,
  ExternalProjectId,
  generateUuid,
  IntegrationId,
} from "@recount/kernel";
import { Effect, Schema } from "effect";

import { ApiKeyCredentials } from "./providers/api-key-credentials.ts";

export const CreateIntegrationCommand = Schema.Struct({
  id: IntegrationId.pipe(
    Schema.withConstructorDefault(
      Effect.sync(() => IntegrationId.make(generateUuid()))
    )
  ),
  provider: IntegrationProvider,
  credentials: ApiKeyCredentials,
});

export type CreateIntegrationCommand = typeof CreateIntegrationCommand.Type;

export const DeleteIntegrationCommand = Schema.Struct({ id: IntegrationId });

export type DeleteIntegrationCommand = typeof DeleteIntegrationCommand.Type;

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
  provider: IntegrationProvider,
  credentials: ApiKeyCredentials,
  ...ImportSelection.fields,
});

export type ApplyImportCommand = typeof ApplyImportCommand.Type;
