import type { ClientNotFoundError } from "@recount/domain/client";
import { ProjectIntegration } from "@recount/domain/integrations";
import {
  Project,
  ProjectOperations,
  projectDefaults,
} from "@recount/domain/project";
import type { ClientNotAssignableError } from "@recount/domain/project";
import type { IntegrationId } from "@recount/kernel";
import { generateUUID, ProjectId, Transaction } from "@recount/kernel";
import { Context, Effect, Layer, Option } from "effect";

import type { IntegrationCredentialsUnreadableError } from "./integration-errors.ts";
import { IntegrationNotFoundError } from "./integration-errors.ts";
import { IntegrationRepository } from "./integration-repository.ts";
import { Integration } from "./integration.ts";
import { ProjectIntegrationRepository } from "./project/project-integration-repository.ts";
import type { LinearCredentials } from "./providers/linear/linear-credentials.ts";
import { LinearProvider } from "./providers/linear/linear-provider.ts";
import type { ProviderError } from "./providers/provider.ts";

interface IntegrationOperationsShape {
  createLinearIntegration: (
    integrationId: IntegrationId,
    credentials: LinearCredentials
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
      const projectOperations = yield* ProjectOperations;
      const projectIntegrationRepository = yield* ProjectIntegrationRepository;

      return IntegrationOperations.of({
        createLinearIntegration: Effect.fn(
          "IntegrationOperations.createLinearIntegration"
        )(function* (integrationId, credentials) {
          yield* linearProvider.validateCredentials(credentials);

          return yield* transaction.run(
            Effect.gen(function* () {
              const integration =
                yield* integrationRepository.insertIntegration(
                  Integration.make({
                    id: integrationId,
                    provider: "linear",
                  })
                );

              yield* integrationRepository.insertCredentials({
                integrationId: integration.id,
                credentials,
              });

              return integration;
            })
          );
        }),
        deleteIntegration: Effect.fn("IntegrationOperations.deleteIntegration")(
          function* (integrationId) {
            const integration = yield* integrationRepository
              .findById(integrationId)
              .pipe(
                Effect.flatMap(
                  Option.match({
                    onNone: () =>
                      Effect.fail(
                        new IntegrationNotFoundError({
                          integrationId,
                        })
                      ),
                    onSome: Effect.succeed,
                  })
                )
              );

            yield* integrationRepository.delete(integration);

            return yield* Effect.void;
          }
        ),
        importProjects: Effect.fn("IntegrationOperations.importProjects")(
          function* (integrationId) {
            const credentials =
              yield* integrationRepository.loadCredentials(integrationId);

            const { externalScopeId, projects } =
              yield* linearProvider.listProjects(credentials);

            return yield* transaction.run(
              Effect.gen(function* () {
                const projectIntegrations =
                  yield* projectIntegrationRepository.listByScope({
                    provider: "linear",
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
                      });

                      const createdProject =
                        yield* projectOperations.create(project);

                      yield* projectIntegrationRepository.insert(
                        ProjectIntegration.make({
                          provider: "linear",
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
