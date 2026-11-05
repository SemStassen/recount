import {
  ClientLookupRepository,
  CreateClientCommand,
} from "@recount/domain/client";
import { planImport } from "@recount/domain/import";
import { CreateProjectCommand, projectDefaults } from "@recount/domain/project";
import { makeCommandOperation, WorkspaceActor } from "@recount/kernel";
import type {
  ClientId,
  CommandOperation,
  CompositionDispatch,
  ExternalClientId,
} from "@recount/kernel";
import { Context, Effect, Layer } from "effect";

import {
  LinkClientCommand,
  LinkLookupRepository,
  LinkOperations,
  LinkProjectCommand,
} from "#capabilities/connector";
import { IntegrationLookupRepository } from "#capabilities/integration";
import { CommandDispatcher } from "#sync";

import {
  ApplyImportCommand,
  ClientImport,
  ImportAllProjectsCommand,
} from "./commands.ts";
import type { ImportSelection } from "./commands.ts";
import { linkExternalRecords } from "./import-links.ts";
import type { LinkedExternalProject } from "./import-links.ts";
import { ImportLock } from "./import-lock.ts";
import { ImportReader } from "./import-reader.ts";
import type { ExternalRecords } from "./import-reader.ts";

interface ImportOperationsShape {
  readonly importAllProjects: CommandOperation<
    typeof ImportAllProjectsCommand,
    { imported: number; skipped: number }
  >;
  readonly applyImport: CommandOperation<
    typeof ApplyImportCommand,
    { imported: number }
  >;
}

export class ImportOperations extends Context.Service<
  ImportOperations,
  ImportOperationsShape
>()("@recount/runtime-server/import/ImportOperations") {
  static readonly layer = Layer.effect(
    ImportOperations,
    Effect.gen(function* () {
      const workspaceActor = yield* WorkspaceActor;
      const integrationLookupRepository = yield* IntegrationLookupRepository;
      const commandDispatcher = yield* CommandDispatcher;
      const linkLookupRepository = yield* LinkLookupRepository;
      const linkOperations = yield* LinkOperations;
      const clientLookupRepository = yield* ClientLookupRepository;
      const importReader = yield* ImportReader;
      const importLock = yield* ImportLock;

      // Concurrent Imports of one External Scope wait for each other here.
      const lockAndPlan = Effect.fnUntraced(function* (
        externalRecords: ExternalRecords,
        externalProjectIds: ImportSelection["externalProjectIds"]
      ) {
        const { provider, externalScopeId } = externalRecords;

        yield* importLock.acquire({ provider, externalScopeId });

        const [clientLinks, projectLinks] = yield* Effect.all(
          [
            linkLookupRepository.listClientLinks({ provider, externalScopeId }),
            linkLookupRepository.listProjectLinks({
              provider,
              externalScopeId,
            }),
          ],
          { concurrency: "unbounded" }
        );

        const linkedClients = yield* Effect.forEach(
          clientLinks,
          Effect.fnUntraced(function* (clientLink) {
            const client = yield* clientLookupRepository.getById(
              clientLink.clientId
            );

            return { externalClientId: clientLink.externalClientId, client };
          }),
          { concurrency: 1 }
        );

        const linkedRecords = linkExternalRecords(externalRecords, {
          clients: linkedClients,
          projects: projectLinks,
        });

        return {
          plan: planImport(linkedRecords, externalProjectIds),
          clientIds: new Map(
            linkedRecords.clients.flatMap((externalClient) =>
              externalClient.clientId === null
                ? []
                : [
                    [
                      externalClient.externalId,
                      externalClient.clientId,
                    ] as const,
                  ]
            )
          ),
        };
      });

      // Both Imports declare Create Project, so this step takes Import all projects' dispatch.
      const importProjects = Effect.fnUntraced(function* (
        { provider, externalScopeId }: ExternalRecords,
        projects: ReadonlyArray<LinkedExternalProject>,
        clientIds: ReadonlyMap<ExternalClientId, ClientId>,
        dispatch: CompositionDispatch<typeof ImportAllProjectsCommand>
      ) {
        yield* Effect.forEach(
          projects,
          Effect.fnUntraced(function* (externalProject) {
            const { externalClientId } = externalProject;

            const clientId =
              externalClientId === null
                ? null
                : (clientIds.get(externalClientId) ?? null);

            // The preview also shows this Project without a client, so the Import continues.
            if (externalClientId !== null && clientId === null) {
              yield* Effect.logWarning(
                "The Import Source did not list the client of an imported Project",
                {
                  provider,
                  externalProjectId: externalProject.externalId,
                  externalClientId,
                }
              );
            }

            const command = yield* CreateProjectCommand.makeEffect({
              input: {
                clientId,
                name: externalProject.name,
                color: externalProject.color ?? projectDefaults.color,
                summary: externalProject.summary ?? projectDefaults.summary,
              },
            });

            yield* dispatch(command);

            const linkCommand = yield* LinkProjectCommand.makeEffect({
              input: {
                provider,
                externalScopeId,
                projectId: command.input.id,
                externalProjectId: externalProject.externalId,
              },
            });

            yield* linkOperations.linkProject(linkCommand);
          }),
          { concurrency: 1, discard: true }
        );
      });

      return ImportOperations.of({
        importAllProjects: makeCommandOperation(
          ImportAllProjectsCommand,
          workspaceActor,
          Effect.fn("ImportOperations.importAllProjects")(function* ({
            input: { id },
          }) {
            const credentials =
              yield* integrationLookupRepository.getCredentials(id);

            const externalRecords = yield* importReader
              .readExternalRecords(credentials)
              .pipe(Effect.orDie);

            const imported = yield* commandDispatcher
              .runInCommandOrder(
                Effect.gen(function* () {
                  const { plan, clientIds } = yield* lockAndPlan(
                    externalRecords,
                    externalRecords.projects.map(
                      (project) => project.externalId
                    )
                  );

                  yield* importProjects(
                    externalRecords,
                    plan.projects,
                    clientIds,
                    commandDispatcher.dispatch
                  );

                  return plan.projects.length;
                })
              )
              .pipe(Effect.orDie);

            return {
              imported,
              skipped: externalRecords.projects.length - imported,
            };
          })
        ),
        applyImport: makeCommandOperation(
          ApplyImportCommand,
          workspaceActor,
          Effect.fn("ImportOperations.applyImport")(function* ({ input }) {
            const externalRecords = yield* importReader.readExternalRecords(
              input.credentials
            );

            const dispatch: CompositionDispatch<typeof ApplyImportCommand> =
              commandDispatcher.dispatch;

            const imported = yield* commandDispatcher.runInCommandOrder(
              Effect.gen(function* () {
                const { provider, externalScopeId } = externalRecords;

                const { plan, clientIds } = yield* lockAndPlan(
                  externalRecords,
                  input.externalProjectIds
                );

                yield* Effect.forEach(
                  plan.clients,
                  Effect.fnUntraced(function* (externalClient) {
                    // The import assistant asks for a choice for each needed client. A missing one means the Import Source changed after the preview.
                    const clientImport = yield* Effect.fromNullishOr(
                      input.clients[externalClient.externalId]
                    );

                    const client = yield* ClientImport.match(clientImport, {
                      Create: Effect.fnUntraced(function* () {
                        const command = yield* CreateClientCommand.makeEffect({
                          input: { name: externalClient.name },
                        });

                        yield* dispatch(command);

                        return { id: command.input.id };
                      }),
                      Link: ({ clientId }) =>
                        clientLookupRepository.getById(clientId),
                    });

                    const linkCommand = yield* LinkClientCommand.makeEffect({
                      input: {
                        provider,
                        externalScopeId,
                        clientId: client.id,
                        externalClientId: externalClient.externalId,
                      },
                    });

                    yield* linkOperations.linkClient(linkCommand);

                    clientIds.set(externalClient.externalId, client.id);
                  }),
                  { concurrency: 1, discard: true }
                );

                yield* importProjects(
                  externalRecords,
                  plan.projects,
                  clientIds,
                  // TypeScript compares two dispatch types by their compositions, so a wrapper converts it.
                  (command) => dispatch(command)
                );

                return plan.projects.length;
              })
            );

            return { imported };
          }, Effect.orDie)
        ),
      });
    })
  );
}
