import { makeCommandOperation, WorkspaceActor } from "@recount/kernel";
import type { CommandOperation } from "@recount/kernel";
import { Context, Effect, Layer, Option } from "effect";

import { ClientLookupRepository } from "#client/operations";
import { ProjectLookupRepository } from "#project/operations";

import { ClientLinkRepository } from "./client/client-link-repository.ts";
import { LinkClientCommand, LinkProjectCommand } from "./commands.ts";
import {
  ExternalProjectAlreadyLinkedError,
  ProjectAlreadyLinkedError,
} from "./connector-errors.ts";
import { ProjectLinkRepository } from "./project/project-link-repository.ts";

interface LinkOperationsShape {
  readonly linkClient: CommandOperation<typeof LinkClientCommand, void>;
  readonly linkProject: CommandOperation<typeof LinkProjectCommand, void>;
}

export class LinkOperations extends Context.Service<
  LinkOperations,
  LinkOperationsShape
>()("@recount/domain/connector/LinkOperations") {
  static readonly layer = Layer.effect(
    LinkOperations,
    Effect.gen(function* () {
      const workspaceActor = yield* WorkspaceActor;
      const clientLookupRepository = yield* ClientLookupRepository;
      const projectLookupRepository = yield* ProjectLookupRepository;
      const clientLinkRepository = yield* ClientLinkRepository;
      const projectLinkRepository = yield* ProjectLinkRepository;

      return LinkOperations.of({
        // An archived Client may be linked: a link records where the Client came from.
        linkClient: makeCommandOperation(
          LinkClientCommand,
          workspaceActor,
          Effect.fn("LinkOperations.linkClient")(function* ({
            _tag,
            ...clientLink
          }) {
            yield* clientLookupRepository.getById(clientLink.clientId);

            yield* clientLinkRepository.upsert(clientLink);
          })
        ),
        linkProject: makeCommandOperation(
          LinkProjectCommand,
          workspaceActor,
          Effect.fn("LinkOperations.linkProject")(function* ({
            _tag,
            projectId,
            ...externalProject
          }) {
            yield* projectLookupRepository.getById(projectId);

            const maybeExisting =
              yield* projectLinkRepository.findByProjectId(projectId);

            if (Option.isSome(maybeExisting)) {
              const existing = maybeExisting.value;

              if (
                existing.provider === externalProject.provider &&
                existing.externalScopeId === externalProject.externalScopeId &&
                existing.externalProjectId === externalProject.externalProjectId
              ) {
                return yield* Effect.void;
              }

              return yield* new ProjectAlreadyLinkedError({ projectId });
            }

            const maybeHolder =
              yield* projectLinkRepository.findByExternalProject(
                externalProject
              );

            if (Option.isSome(maybeHolder)) {
              const holder = maybeHolder.value;

              return yield* new ExternalProjectAlreadyLinkedError({
                projectId: holder.projectId,
              });
            }

            return yield* projectLinkRepository.insert({
              projectId,
              ...externalProject,
            });
          })
        ),
      });
    })
  );
}

export const connectorSyncCommandHandlers = (
  linkOperations: LinkOperations["Service"]
) => ({
  "connector/LinkClient": linkOperations.linkClient,
  "connector/LinkProject": linkOperations.linkProject,
});
