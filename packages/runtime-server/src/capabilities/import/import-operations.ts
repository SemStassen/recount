import {
  ClientLookupRepository,
  CreateClientCommand,
} from "@recount/domain/client";
import { planImport } from "@recount/domain/import";
import { CreateProjectCommand, projectDefaults } from "@recount/domain/project";
import { makeCommandOperation, WorkspaceActor } from "@recount/kernel";
import type { CommandOperation, CompositionParts } from "@recount/kernel";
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

      const parts: CompositionParts<typeof ApplyImportCommand> = {
        "client/CreateClient": commandDispatcher.dispatch,
        "connector/LinkClient": linkOperations.linkClient,
        "project/CreateProject": commandDispatcher.dispatch,
        "connector/LinkProject": linkOperations.linkProject,
      };

      const importExternalRecords = Effect.fnUntraced(function* (
        externalRecords: ExternalRecords,
        { externalProjectIds, clients }: ImportSelection
      ) {
        const { provider, externalScopeId } = externalRecords;

        return yield* commandDispatcher.runInCommandOrder(
          Effect.gen(function* () {
            yield* importLock.acquire({ provider, externalScopeId });

            const [clientLinks, projectLinks] = yield* Effect.all(
              [
                linkLookupRepository.listClientLinks({
                  provider,
                  externalScopeId,
                }),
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

                return {
                  externalClientId: clientLink.externalClientId,
                  client,
                };
              }),
              { concurrency: 1 }
            );

            const linkedRecords = linkExternalRecords(externalRecords, {
              clients: linkedClients,
              projects: projectLinks,
            });

            const plan = planImport(linkedRecords, externalProjectIds);

            const clientIds = new Map(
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
            );

            yield* Effect.forEach(
              plan.clients,
              Effect.fnUntraced(function* (externalClient) {
                // The import assistant asks for a choice for each needed client. A missing one means the Import Source changed after the preview.
                const clientImport = yield* Effect.fromNullishOr(
                  clients[externalClient.externalId]
                );

                const client = yield* ClientImport.match(clientImport, {
                  Create: Effect.fnUntraced(function* () {
                    const command = yield* CreateClientCommand.makeEffect({
                      input: {
                        name: externalClient.name,
                      },
                    });

                    yield* parts["client/CreateClient"](command);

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

                yield* parts["connector/LinkClient"](linkCommand);

                clientIds.set(externalClient.externalId, client.id);
              }),
              { concurrency: 1, discard: true }
            );

            yield* Effect.forEach(
              plan.projects,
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

                yield* parts["project/CreateProject"](command);

                const linkCommand = yield* LinkProjectCommand.makeEffect({
                  input: {
                    provider,
                    externalScopeId,
                    projectId: command.input.id,
                    externalProjectId: externalProject.externalId,
                  },
                });

                yield* parts["connector/LinkProject"](linkCommand);
              }),
              { concurrency: 1, discard: true }
            );

            return plan.projects.length;
          })
        );
      }, Effect.orDie);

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

            const imported = yield* importExternalRecords(externalRecords, {
              externalProjectIds: externalRecords.projects.map(
                (project) => project.externalId
              ),
              clients: {},
            });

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
            const externalRecords = yield* importReader
              .readExternalRecords(input.credentials)
              .pipe(Effect.orDie);

            const imported = yield* importExternalRecords(
              externalRecords,
              input
            );

            return { imported };
          })
        ),
      });
    })
  );
}
