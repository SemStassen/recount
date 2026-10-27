import { Client, ClientOperations } from "@recount/domain/client";
import type { ClientName, ClientNotFoundError } from "@recount/domain/client";
import { ProjectIntegration } from "@recount/domain/integrations";
import type { IntegrationProvider } from "@recount/domain/integrations";
import {
  Project,
  ProjectOperations,
  projectDefaults,
} from "@recount/domain/project";
import type { ClientNotAssignableError } from "@recount/domain/project";
import type { IntegrationId } from "@recount/kernel";
import {
  ClientId,
  generateUUID,
  ProjectId,
  Transaction,
} from "@recount/kernel";
import { Context, Effect, Layer } from "effect";

import { ClientQueries } from "#capabilities/client";

import type { IntegrationCredentialsUnreadableError } from "./integration-errors.ts";
import { IntegrationNotFoundError } from "./integration-errors.ts";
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
      const clientQueries = yield* ClientQueries;
      const projectOperations = yield* ProjectOperations;
      const projectIntegrationRepository = yield* ProjectIntegrationRepository;

      const providers = {
        linear: linearProvider,
        float: floatProvider,
      } satisfies Record<IntegrationProvider, ProviderShape>;

      const findIntegration = Effect.fn(
        "IntegrationOperations.findIntegration"
      )(function* (integrationId: IntegrationId) {
        return yield* integrationRepository
          .findById(integrationId)
          .pipe(
            Effect.flatMap(
              Effect.fromOption(
                () => new IntegrationNotFoundError({ integrationId })
              )
            )
          );
      });

      return IntegrationOperations.of({
        createIntegration: Effect.fn("IntegrationOperations.createIntegration")(
          function* (integrationId, provider, credentials) {
            yield* providers[provider].validateCredentials(credentials);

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
            const integration = yield* findIntegration(integrationId);

            yield* integrationRepository.delete(integration);

            return yield* Effect.void;
          }
        ),
        importProjects: Effect.fn("IntegrationOperations.importProjects")(
          function* (integrationId) {
            const integration = yield* findIntegration(integrationId);

            const credentials =
              yield* integrationRepository.getCredentials(integrationId);

            const { externalScopeId, projects } =
              yield* providers[integration.provider].listProjects(credentials);

            return yield* transaction.run(
              Effect.gen(function* () {
                const projectIntegrations =
                  yield* projectIntegrationRepository.listByScope({
                    provider: integration.provider,
                    externalScopeId,
                  });

                const seenExternalProjectIds = new Set(
                  projectIntegrations.map(
                    (projectIntegration) => projectIntegration.externalProjectId
                  )
                );

                const projectsToImport = projects.filter((externalProject) => {
                  if (seenExternalProjectIds.has(externalProject.id)) {
                    return false;
                  }

                  seenExternalProjectIds.add(externalProject.id);

                  return true;
                });

                // Imported Projects join an unarchived Client with the same name.
                const clientIds = new Map<ClientName, ClientId>(
                  (yield* clientQueries.list)
                    .filter((client) => client.archivedAt === null)
                    .map((client) => [client.name, client.id])
                );

                const resolveClientId = Effect.fn(
                  "IntegrationOperations.resolveClientId"
                )(function* (clientName: ClientName) {
                  const clientId = clientIds.get(clientName);

                  if (clientId !== undefined) {
                    return clientId;
                  }

                  const client = yield* clientOperations.create(
                    Client.make({
                      id: ClientId.make(generateUUID()),
                      name: clientName,
                    })
                  );

                  clientIds.set(client.name, client.id);

                  return client.id;
                });

                yield* Effect.forEach(
                  projectsToImport,
                  Effect.fn("IntegrationOperations.importProject")(
                    function* (externalProject) {
                      const project = Project.make({
                        ...projectDefaults,
                        id: ProjectId.make(generateUUID()),
                        name: externalProject.name,
                        color: externalProject.color ?? projectDefaults.color,
                        summary: externalProject.summary,
                        clientId:
                          externalProject.clientName === null
                            ? null
                            : yield* resolveClientId(
                                externalProject.clientName
                              ),
                      });

                      const createdProject =
                        yield* projectOperations.create(project);

                      yield* projectIntegrationRepository.insert(
                        ProjectIntegration.make({
                          provider: integration.provider,
                          externalScopeId,
                          projectId: createdProject.id,
                          externalProjectId: externalProject.id,
                        })
                      );
                    }
                  ),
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
