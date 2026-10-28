import { IntegrationProvider } from "@recount/domain/integrations";
import {
  ClientId,
  ExternalClientId,
  ExternalProjectId,
  generateUUID,
  IntegrationId,
} from "@recount/kernel";
import { Effect, Schema } from "effect";

import { ApiKeyCredentials } from "./providers/api-key-credentials.ts";

export const CreateIntegrationCommand = Schema.Struct({
  id: IntegrationId.pipe(
    Schema.withConstructorDefault(
      Effect.sync(() => IntegrationId.make(generateUUID()))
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
  Schema.TaggedStruct("Create", { externalClientId: ExternalClientId }),
  Schema.TaggedStruct("Link", {
    externalClientId: ExternalClientId,
    clientId: ClientId,
  }),
]).pipe(Schema.toTaggedUnion("_tag"));

export const ApplyImportCommand = Schema.Struct({
  provider: IntegrationProvider,
  credentials: ApiKeyCredentials,
  externalProjectIds: Schema.Array(ExternalProjectId),
  clients: Schema.Array(ClientImport),
});

export type ApplyImportCommand = typeof ApplyImportCommand.Type;
