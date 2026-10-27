import { Client, ClientOperations } from "@recount/domain/client";
import type { ClientNotFoundError } from "@recount/domain/client";
import {
  ClientIntegration,
  ProjectIntegration,
} from "@recount/domain/integrations";
import {
  Project,
  ProjectOperations,
  projectDefaults,
} from "@recount/domain/project";
import type { ClientNotAssignableError } from "@recount/domain/project";
import type { IntegrationId, IntegrationProvider } from "@recount/kernel";
import {
  ClientId,
  generateUUID,
  ProjectId,
  Transaction,
} from "@recount/kernel";
import { Context, Effect, Layer } from "effect";

import { ClientIntegrationRepository } from "./client/client-integration-repository.ts";
import type {
  IntegrationCredentialsUnreadableError,
  IntegrationNotFoundError,
} from "./integration-errors.ts";
import { IntegrationRepository } from "./integration-repository.ts";
import { Integration } from "./integration.ts";
import { ProjectIntegrationRepository } from "./project/project-integration-repository.ts";
import type { ApiKeyCredentials } from "./providers/api-key-credentials.ts";
import { FloatProvider } from "./providers/float/float-provider.ts";
import { LinearProvider } from "./providers/linear/linear-provider.ts";
import type { ProviderError, ProviderShape } from "./providers/provider.ts";

interface IntegrationOperationsShape {
  createIntegration: (
    integrationId: IntegrationId,
    provider: IntegrationProvider,
    credentials: ApiKeyCredentials
  ) => Effect.Effect<Integration, ProviderError>;
  deleteIntegration: (
    integrationId: IntegrationId
  ) => Effect.Effect<void, IntegrationNotFoundError>;
  importProjects: (
    integrationId: IntegrationId
  ) => Effect.Effect<
    { imported: number; skipped: number },
    | IntegrationNotFoundError
    | IntegrationCredentialsUnreadableError
    | ProviderError
    | ClientNotFoundError
    | ClientNotAssignableError
  >;
}

export class IntegrationOperations extends Context.Service<
  IntegrationOperations,
  IntegrationOperationsShape
>()("@recount/integrations/IntegrationOperations") {
  static readonly layer = Layer.effect(
    IntegrationOperations,
    Effect.gen(function* () {
      const transaction = yield* Transaction;
      const integrationRepository = yield* IntegrationRepository;
      const linearProvider = yield* LinearProvider;
      const floatProvider = yield* FloatProvider;
      const clientOperations = yield* ClientOperations;
      const clientIntegrationRepository = yield* ClientIntegrationRepository;
      const projectOperations = yield* ProjectOperations;
      const projectIntegrationRepository = yield* ProjectIntegrationRepository;

      const providers = {
        linear: linearProvider,
        float: floatProvider,
      } satisfies Record<IntegrationProvider, ProviderShape>;

      return IntegrationOperations.of({
        createIntegration: Effect.fn("IntegrationOperations.createIntegration")(
          function* (integrationId, provider, credentials) {
            yield* providers[provider](credentials).getExternalScopeId;

            return yield* transaction.run(
              Effect.gen(function* () {
                const integration =
                  yield* integrationRepository.insertIntegration(
                    Integration.make({
                      id: integrationId,
                      provider,
                    })
                  );

                yield* integrationRepository.insertCredentials({
                  integrationId: integration.id,
                  credentials,
                });

                return integration;
              })
            );
          }
        ),
        deleteIntegration: Effect.fn("IntegrationOperations.deleteIntegration")(
          function* (integrationId) {
            const integration =
              yield* integrationRepository.getById(integrationId);

            yield* integrationRepository.delete(integration);

            return yield* Effect.void;
          }
        ),
        importProjects: Effect.fn("IntegrationOperations.importProjects")(
          function* (integrationId) {
            const integration =
              yield* integrationRepository.getById(integrationId);

            const credentials =
              yield* integrationRepository.getCredentials(integrationId);

            const provider = providers[integration.provider](credentials);

            const { externalScopeId, clients, projects } = yield* Effect.all(
              {
                externalScopeId: provider.getExternalScopeId,
                clients: provider.listClients,
                projects: provider.listProjects,
              },
              { concurrency: "unbounded" }
            );

            return yield* transaction.run(
              Effect.gen(function* () {
                const projectIntegrations =
                  yield* projectIntegrationRepository.listByScope({
                    provider: integration.provider,
                    externalScopeId,
                  });

                const linkedProjectIds = new Set(
                  projectIntegrations.map(
                    (projectIntegration) => projectIntegration.externalProjectId
                  )
                );

                const projectsToImport = projects.filter(
                  (externalProject) => !linkedProjectIds.has(externalProject.id)
                );

                const linkedClientIds = new Map(
                  (yield* clientIntegrationRepository.listByScope({
                    provider: integration.provider,
                    externalScopeId,
                  })).map((clientIntegration) => [
                    clientIntegration.externalClientId,
                    clientIntegration.clientId,
                  ])
                );

                const referencedClientIds = new Set(
                  projectsToImport.map(
                    (externalProject) => externalProject.clientId
                  )
                );

                const importedClientIds = yield* Effect.forEach(
                  clients.filter(
                    (externalClient) =>
                      referencedClientIds.has(externalClient.id) &&
                      !linkedClientIds.has(externalClient.id)
                  ),
                  Effect.fnUntraced(function* (externalClient) {
                    const client = yield* clientOperations.create(
                      Client.make({
                        id: ClientId.make(generateUUID()),
                        name: externalClient.name,
                      })
                    );

                    yield* clientIntegrationRepository.insert(
                      ClientIntegration.make({
                        provider: integration.provider,
                        externalScopeId,
                        clientId: client.id,
                        externalClientId: externalClient.id,
                      })
                    );

                    return [externalClient.id, client.id] as const;
                  }),
                  { concurrency: 1 }
                );

                const clientIds = new Map([
                  ...linkedClientIds,
                  ...importedClientIds,
                ]);

                yield* Effect.forEach(
                  projectsToImport,
                  Effect.fnUntraced(function* (externalProject) {
                    const project = yield* projectOperations.create(
                      Project.make({
                        ...projectDefaults,
                        id: ProjectId.make(generateUUID()),
                        name: externalProject.name,
                        color: externalProject.color ?? projectDefaults.color,
                        summary:
                          externalProject.summary ?? projectDefaults.summary,
                        clientId:
                          externalProject.clientId === null
                            ? null
                            : (clientIds.get(externalProject.clientId) ?? null),
                      })
                    );

                    yield* projectIntegrationRepository.insert(
                      ProjectIntegration.make({
                        provider: integration.provider,
                        externalScopeId,
                        projectId: project.id,
                        externalProjectId: externalProject.id,
                      })
                    );
                  }),
                  { concurrency: 1, discard: true }
                );

                return {
                  imported: projectsToImport.length,
                  skipped: projects.length - projectsToImport.length,
                };
              })
            );
          }
        ),
      });
    })
  );
}
