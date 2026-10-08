import type { RepositoryError, TransactionError } from "@recount/kernel";
import {
  generateUUID,
  IntegrationId,
  ProjectId,
  Transaction,
} from "@recount/kernel";
import type { ClientNotFoundError } from "@recount/modules/client";
import { ProjectIntegration } from "@recount/modules/integrations";
import {
  Project,
  ProjectOperations,
  projectDefaults,
} from "@recount/modules/project";
import type { ClientNotAssignableError } from "@recount/modules/project";
import { Context, Effect, Layer, Option, Schema } from "effect";

import type { EncryptionError } from "#shared/encryption.ts";

import type { IntegrationCredentialsUnreadableError } from "./integration-errors.ts";
import { IntegrationNotFoundError } from "./integration-errors.ts";
import { IntegrationRepository } from "./integration-repository.ts";
import { Integration } from "./integration.ts";
import { ProjectIntegrationRepository } from "./project/project-integration-repository.ts";
import { LinearCredentials } from "./providers/linear/linear-credentials.ts";
import { LinearProvider } from "./providers/linear/linear-provider.ts";
import type { ProviderError } from "./providers/provider.ts";

export const CreateLinearIntegrationCommand = Schema.Struct({
  id: IntegrationId.pipe(
    Schema.withConstructorDefault(
      Effect.sync(() => IntegrationId.make(generateUUID()))
    )
  ),
  provider: Schema.Literal("linear"),
  credentials: LinearCredentials,
});

export type CreateLinearIntegrationCommand =
  typeof CreateLinearIntegrationCommand.Type;

export const DeleteIntegrationCommand = Schema.Struct({
  id: IntegrationId,
});

export type DeleteIntegrationCommand = typeof DeleteIntegrationCommand.Type;

export const ImportIntegrationProjectsCommand = Schema.Struct({
  id: IntegrationId,
});

export type ImportIntegrationProjectsCommand =
  typeof ImportIntegrationProjectsCommand.Type;

interface IntegrationOperationsShape {
  createLinearIntegration: (
    command: CreateLinearIntegrationCommand
  ) => Effect.Effect<
    Integration,
    | EncryptionError
    | ProviderError
    | RepositoryError.Unexpected
    | TransactionError
  >;
  deleteIntegration: (
    command: DeleteIntegrationCommand
  ) => Effect.Effect<
    void,
    IntegrationNotFoundError | RepositoryError.Unexpected
  >;
  importProjects: (
    command: ImportIntegrationProjectsCommand
  ) => Effect.Effect<
    { imported: number; skipped: number },
    | IntegrationNotFoundError
    | IntegrationCredentialsUnreadableError
    | ProviderError
    | ClientNotFoundError
    | ClientNotAssignableError
    | RepositoryError.Unexpected
    | TransactionError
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
      const integrationRepo = yield* IntegrationRepository;
      const linearProvider = yield* LinearProvider;
      const projectOperations = yield* ProjectOperations;
      const projectIntegrationRepo = yield* ProjectIntegrationRepository;

      return IntegrationOperations.of({
        createLinearIntegration: Effect.fn(
          "IntegrationOperations.createLinearIntegration"
        )(function* (command) {
          yield* linearProvider.validateCredentials(command.credentials);

          return yield* transaction.run(
            Effect.gen(function* () {
              const integration = yield* integrationRepo.insertIntegration(
                Integration.make({
                  id: command.id,
                  provider: command.provider,
                })
              );

              yield* integrationRepo.insertCredentials({
                integrationId: integration.id,
                credentials: command.credentials,
              });

              return integration;
            })
          );
        }),
        deleteIntegration: Effect.fn("IntegrationOperations.deleteIntegration")(
          function* (command) {
            const integration = yield* integrationRepo
              .findById(command.id)
              .pipe(
                Effect.flatMap(
                  Option.match({
                    onNone: () =>
                      Effect.fail(
                        new IntegrationNotFoundError({
                          integrationId: command.id,
                        })
                      ),
                    onSome: Effect.succeed,
                  })
                )
              );

            yield* integrationRepo.delete(integration);

            return yield* Effect.void;
          }
        ),
        importProjects: Effect.fn("IntegrationOperations.importProjects")(
          function* (command) {
            const credentials = yield* integrationRepo.loadCredentials(
              command.id
            );

            const { externalScopeId, projects } =
              yield* linearProvider.listProjects(credentials);

            return yield* transaction.run(
              Effect.gen(function* () {
                const projectIntegrations =
                  yield* projectIntegrationRepo.listByScope({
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

                      yield* projectOperations.create(project);
                      yield* projectIntegrationRepo.insert(
                        ProjectIntegration.make({
                          provider: "linear",
                          externalScopeId,
                          projectId: project.id,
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
