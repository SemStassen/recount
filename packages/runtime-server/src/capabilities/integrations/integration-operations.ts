import {
  Client,
  ClientLookupRepository,
  ClientOperations,
} from "@recount/domain/client";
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
import { ClientImportChoice } from "./commands.ts";
import type { ImportPlan } from "./commands.ts";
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
  applyImport: (
    provider: IntegrationProvider,
    credentials: ApiKeyCredentials,
    plan: ImportPlan
  ) => Effect.Effect<
    { imported: number },
    ProviderError | ClientNotFoundError | ClientNotAssignableError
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
      const projectOperations = yield* ProjectOperations;
      const projectIntegrationRepository = yield* ProjectIntegrationRepository;
      const clientIntegrationRepository = yield* ClientIntegrationRepository;
      const clientOperations = yield* ClientOperations;
      const clientLookup = yield* ClientLookupRepository;

      const providers = {
        linear: linearProvider,
        float: floatProvider,
      } satisfies Record<IntegrationProvider, ProviderShape>;

      const readUpstream = Effect.fnUntraced(function* (
        provider: IntegrationProvider,
        credentials: ApiKeyCredentials
      ) {
        const upstream = providers[provider](credentials);

        return {
          provider,
          ...(yield* Effect.all(
            {
              externalScopeId: upstream.getExternalScopeId,
              clients: upstream.listClients,
              projects: upstream.listProjects,
            },
            { concurrency: "unbounded" }
          )),
        };
      });

      /** Creates the planned Projects and their Clients. Records that are already linked stay as they are. */
      const importUpstream = Effect.fnUntraced(function* (
        upstream: Effect.Success<ReturnType<typeof readUpstream>>,
        plan: ImportPlan
      ) {
        const { provider, externalScopeId } = upstream;

        return yield* transaction.run(
          Effect.gen(function* () {
            const clientIntegrations =
              yield* clientIntegrationRepository.listByScope({
                provider,
                externalScopeId,
              });

            const projectIntegrations =
              yield* projectIntegrationRepository.listByScope({
                provider,
                externalScopeId,
              });

            const linkedProjectIds = new Set(
              projectIntegrations.map(
                (projectIntegration) => projectIntegration.externalProjectId
              )
            );

            const plannedProjectIds = new Set(plan.externalProjectIds);

            const projectsToImport = upstream.projects.filter(
              (externalProject) =>
                plannedProjectIds.has(externalProject.id) &&
                !linkedProjectIds.has(externalProject.id)
            );

            const clientIds = new Map(
              clientIntegrations.map((clientIntegration) => [
                clientIntegration.externalClientId,
                clientIntegration.clientId,
              ])
            );

            const neededClientIds = new Set(
              projectsToImport.flatMap((externalProject) =>
                externalProject.clientId === null
                  ? []
                  : [externalProject.clientId]
              )
            );

            const choices = new Map(
              plan.clients.map(({ externalClientId, choice }) => [
                externalClientId,
                choice,
              ])
            );

            const clientsToLink = upstream.clients.filter(
              (externalClient) =>
                neededClientIds.has(externalClient.id) &&
                !clientIds.has(externalClient.id)
            );

            yield* Effect.forEach(
              clientsToLink,
              Effect.fnUntraced(function* (externalClient) {
                const choice = choices.get(externalClient.id);

                // Without a choice, the client's Projects import without a Client.
                if (choice === undefined) {
                  return;
                }

                const client = yield* ClientImportChoice.match(choice, {
                  Create: () =>
                    clientOperations.create(
                      Client.make({
                        id: ClientId.make(generateUUID()),
                        name: externalClient.name,
                      })
                    ),
                  Link: ({ clientId }) => clientLookup.getById(clientId),
                });

                yield* clientIntegrationRepository.insert(
                  ClientIntegration.make({
                    provider,
                    externalScopeId,
                    clientId: client.id,
                    externalClientId: externalClient.id,
                  })
                );

                clientIds.set(externalClient.id, client.id);
              }),
              { concurrency: 1, discard: true }
            );

            yield* Effect.forEach(
              projectsToImport,
              Effect.fnUntraced(function* (externalProject) {
                const project = yield* projectOperations.create(
                  Project.make({
                    ...projectDefaults,
                    id: ProjectId.make(generateUUID()),
                    clientId:
                      externalProject.clientId === null
                        ? null
                        : (clientIds.get(externalProject.clientId) ?? null),
                    name: externalProject.name,
                    color: externalProject.color ?? projectDefaults.color,
                    summary: externalProject.summary ?? projectDefaults.summary,
                  })
                );

                yield* projectIntegrationRepository.insert(
                  ProjectIntegration.make({
                    provider,
                    externalScopeId,
                    projectId: project.id,
                    externalProjectId: externalProject.id,
                  })
                );
              }),
              { concurrency: 1, discard: true }
            );

            return projectsToImport.length;
          })
        );
      });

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

            const upstream = yield* readUpstream(
              integration.provider,
              credentials
            );

            const imported = yield* importUpstream(upstream, {
              externalProjectIds: upstream.projects.map(
                (project) => project.id
              ),
              clients: [],
            });

            return {
              imported,
              skipped: upstream.projects.length - imported,
            };
          }
        ),
        applyImport: Effect.fn("IntegrationOperations.applyImport")(
          function* (provider, credentials, plan) {
            const upstream = yield* readUpstream(provider, credentials);

            const imported = yield* importUpstream(upstream, plan);

            return { imported };
          }
        ),
      });
    })
  );
}
