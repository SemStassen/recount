import {
  ClientLookupRepository,
  CreateClientCommand,
} from "@recount/domain/client";
import {
  LinkClientCommand,
  LinkProjectCommand,
} from "@recount/domain/connector";
import {
  ClientImport,
  ImportClientChoiceMissingError,
  planImport,
  ApplyImportCommand,
  ApplyIntegrationImportCommand,
} from "@recount/domain/import";
import type { ImportSelection } from "@recount/domain/import";
import {
  canAssignClient,
  ClientNotAssignableError,
  CreateProjectCommand,
  projectDefaults,
} from "@recount/domain/project";
import { makePreparedCommandOperation, WorkspaceActor } from "@recount/kernel";
import type {
  ClientId,
  CommandOperation,
  ExternalClientId,
} from "@recount/kernel";
import { Context, Effect, Layer } from "effect";

import { LinkLookupRepository } from "#capabilities/connector";
import { IntegrationLookupRepository } from "#capabilities/integration";
import { NestedDispatch } from "#command-log";
import type { DispatchWithin } from "#command-log";

import { linkExternalRecords } from "./import-links.ts";
import type { LinkedExternalProject } from "./import-links.ts";
import { ImportReader } from "./import-reader.ts";
import type { ExternalRecords } from "./import-reader.ts";

interface ImportOperationsShape {
  readonly applyIntegration: CommandOperation<
    typeof ApplyIntegrationImportCommand
  >;
  readonly apply: CommandOperation<typeof ApplyImportCommand>;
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
      const nestedDispatch = yield* NestedDispatch;
      const linkLookupRepository = yield* LinkLookupRepository;
      const clientLookupRepository = yield* ClientLookupRepository;
      const importReader = yield* ImportReader;

      // Runs in the Import's transaction, after any other Import of the Workspace commits, so it plans against current links.
      const planImportFromLinks = Effect.fnUntraced(function* (
        externalRecords: ExternalRecords,
        externalProjectIds: ImportSelection["externalProjectIds"]
      ) {
        const { provider, externalScopeId } = externalRecords;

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
            // A Client Link references its Client by foreign key.
            const client = yield* clientLookupRepository
              .getById(clientLink.clientId)
              .pipe(Effect.orDie);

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

      const importProjects = Effect.fnUntraced(function* (
        { provider, externalScopeId }: ExternalRecords,
        projects: ReadonlyArray<LinkedExternalProject>,
        clientIds: ReadonlyMap<ExternalClientId, ClientId>,
        dispatch: DispatchWithin<"manageProjects">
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

            // Made from records the reader already decoded, so an invalid one is a bug.
            const command = yield* CreateProjectCommand.makeEffect({
              clientId,
              name: externalProject.name,
              color: externalProject.color ?? projectDefaults.color,
              summary: externalProject.summary ?? projectDefaults.summary,
            }).pipe(Effect.orDie);

            yield* dispatch(command);

            yield* dispatch(
              LinkProjectCommand.make({
                provider,
                externalScopeId,
                projectId: command.projectId,
                externalProjectId: externalProject.externalId,
              })
            );
          }),
          { concurrency: 1, discard: true }
        );
      });

      const importEveryProject = Effect.fnUntraced(function* (
        externalRecords: ExternalRecords
      ) {
        const { plan, clientIds } = yield* planImportFromLinks(
          externalRecords,
          externalRecords.projects.map((project) => project.externalId)
        );

        yield* importProjects(
          externalRecords,
          plan.projects,
          clientIds,
          nestedDispatch.within(ApplyIntegrationImportCommand)
        );

        return {
          imported: plan.projects.length,
          skipped: externalRecords.projects.length - plan.projects.length,
        };
      });

      const importSelection = Effect.fnUntraced(function* (
        externalRecords: ExternalRecords,
        { externalProjectIds, clients }: ImportSelection
      ) {
        const dispatch = nestedDispatch.within(ApplyImportCommand);

        const { provider, externalScopeId } = externalRecords;

        const { plan, clientIds } = yield* planImportFromLinks(
          externalRecords,
          externalProjectIds
        );

        yield* Effect.forEach(
          plan.clients,
          Effect.fnUntraced(function* (externalClient) {
            // The Import Source gained a client since the preview, so the caller has not chosen for it.
            const clientImport = yield* Effect.fromNullishOr(
              clients[externalClient.externalId]
            ).pipe(
              Effect.mapError(
                () =>
                  new ImportClientChoiceMissingError({
                    externalClientId: externalClient.externalId,
                  })
              )
            );

            const client = yield* ClientImport.match(clientImport, {
              Create: Effect.fnUntraced(function* () {
                const command = yield* CreateClientCommand.makeEffect({
                  name: externalClient.name,
                }).pipe(Effect.orDie);

                yield* dispatch(command);

                return { id: command.clientId };
              }),
              Link: Effect.fnUntraced(function* ({ clientId }) {
                const linkedClient =
                  yield* clientLookupRepository.getById(clientId);

                if (!canAssignClient(linkedClient)) {
                  return yield* new ClientNotAssignableError({
                    clientId,
                  });
                }

                return linkedClient;
              }),
            });

            yield* dispatch(
              LinkClientCommand.make({
                provider,
                externalScopeId,
                clientId: client.id,
                externalClientId: externalClient.externalId,
              })
            );

            clientIds.set(externalClient.externalId, client.id);
          }),
          { concurrency: 1, discard: true }
        );

        yield* importProjects(
          externalRecords,
          plan.projects,
          clientIds,
          dispatch
        );

        return { imported: plan.projects.length };
      });

      return ImportOperations.of({
        applyIntegration: makePreparedCommandOperation(
          ApplyIntegrationImportCommand,
          workspaceActor,
          Effect.fn("ImportOperations.applyIntegration")(function* ({
            integrationId,
          }) {
            const credentials =
              yield* integrationLookupRepository.getCredentials(integrationId);

            const externalRecords =
              yield* importReader.readExternalRecords(credentials);

            return () => importEveryProject(externalRecords);
          })
        ),
        apply: makePreparedCommandOperation(
          ApplyImportCommand,
          workspaceActor,
          Effect.fn("ImportOperations.apply")(function* ({
            credentials,
            ...selection
          }) {
            const externalRecords =
              yield* importReader.readExternalRecords(credentials);

            return () => importSelection(externalRecords, selection);
          })
        ),
      });
    })
  );
}
