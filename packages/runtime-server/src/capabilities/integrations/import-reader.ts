import { ClientLookupRepository } from "@recount/domain/client";
import type { IntegrationProvider } from "@recount/domain/integrations";
import { Transaction } from "@recount/kernel";
import type { ClientId, ExternalScopeId, ProjectId } from "@recount/kernel";
import { Context, Effect, Layer } from "effect";

import { ClientIntegrationRepository } from "./client/client-integration-repository.ts";
import { ProjectIntegrationRepository } from "./project/project-integration-repository.ts";
import type { ApiKeyCredentials } from "./providers/api-key-credentials.ts";
import { IntegrationProviders } from "./providers/integration-providers.ts";
import type {
  ExternalClient,
  ExternalProject,
  ProviderError,
} from "./providers/provider.ts";

export interface ExternalRecords {
  readonly provider: IntegrationProvider;
  readonly externalScopeId: ExternalScopeId;
  readonly clients: ReadonlyArray<ExternalClient>;
  readonly projects: ReadonlyArray<ExternalProject>;
}

/** External records with the local record an Import links each one to. */
interface LinkedExternalRecords {
  readonly clients: ReadonlyArray<
    ExternalClient & { clientId: ClientId | null }
  >;
  readonly projects: ReadonlyArray<
    ExternalProject & { projectId: ProjectId | null }
  >;
}

interface ImportReaderShape {
  readonly readExternalRecords: (
    provider: IntegrationProvider,
    credentials: ApiKeyCredentials
  ) => Effect.Effect<ExternalRecords, ProviderError>;
  readonly withLinks: (
    externalRecords: ExternalRecords
  ) => Effect.Effect<LinkedExternalRecords>;
}

export class ImportReader extends Context.Service<
  ImportReader,
  ImportReaderShape
>()("@recount/integrations/ImportReader") {
  static readonly layer = Layer.effect(
    ImportReader,
    Effect.gen(function* () {
      const transaction = yield* Transaction;
      const integrationProviders = yield* IntegrationProviders;
      const clientIntegrationRepository = yield* ClientIntegrationRepository;
      const projectIntegrationRepository = yield* ProjectIntegrationRepository;
      const clientLookup = yield* ClientLookupRepository;

      return ImportReader.of({
        readExternalRecords: Effect.fn("ImportReader.readExternalRecords")(
          function* (provider, credentials) {
            const integrationProvider =
              integrationProviders.get(provider)(credentials);

            const records = yield* Effect.all(
              {
                externalScopeId: integrationProvider.getExternalScopeId,
                clients: integrationProvider.listClients,
                projects: integrationProvider.listProjects,
              },
              { concurrency: "unbounded" }
            );

            return { provider, ...records };
          }
        ),
        withLinks: Effect.fn("ImportReader.withLinks")(
          function* ({ provider, externalScopeId, clients, projects }) {
            const [clientIntegrations, projectIntegrations] = yield* Effect.all(
              [
                clientIntegrationRepository.listByScope({
                  provider,
                  externalScopeId,
                }),
                projectIntegrationRepository.listByScope({
                  provider,
                  externalScopeId,
                }),
              ],
              { concurrency: "unbounded" }
            );

            const linkedClients = yield* Effect.forEach(
              clientIntegrations,
              Effect.fnUntraced(function* (clientIntegration) {
                const client = yield* clientLookup.getById(
                  clientIntegration.clientId
                );

                return [clientIntegration.externalClientId, client] as const;
              }),
              { concurrency: "unbounded" }
            );

            // An archived Client cannot get new Projects. An Import thus links its external client again.
            const clientIds = new Map(
              linkedClients
                .filter(([, client]) => client.archivedAt === null)
                .map(([externalClientId, client]) => [
                  externalClientId,
                  client.id,
                ])
            );

            const projectIds = new Map(
              projectIntegrations.map((projectIntegration) => [
                projectIntegration.externalProjectId,
                projectIntegration.projectId,
              ])
            );

            return {
              clients: clients.map((client) => ({
                ...client,
                clientId: clientIds.get(client.id) ?? null,
              })),
              projects: projects.map((project) => ({
                ...project,
                projectId: projectIds.get(project.id) ?? null,
              })),
            };
          },
          transaction.run,
          Effect.orDie
        ),
      });
    })
  );
}
