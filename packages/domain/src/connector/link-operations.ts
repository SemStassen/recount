import { makeCommandOperation, WorkspaceActor } from "@recount/kernel";
import type { CommandOperation } from "@recount/kernel";
import { Context, Effect, Layer, Option } from "effect";

import { ClientLookupRepository } from "#client";
import { ProjectLookupRepository } from "#project";

import { ClientLinkRepository } from "./client/client-link-repository.ts";
import { LinkClientCommand, LinkProjectCommand } from "./commands.ts";
import {
  ExternalProjectAlreadyLinkedError,
  ProjectAlreadyLinkedError,
} from "./connector-errors.ts";
import { ProjectLinkRepository } from "./project/project-link-repository.ts";

interface LinkOperationsShape {
  readonly linkClient: CommandOperation<typeof LinkClientCommand>;
  readonly linkProject: CommandOperation<typeof LinkProjectCommand>;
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

            if (
              Option.isSome(
                yield* projectLinkRepository.findByProjectId(projectId)
              )
            ) {
              return yield* new ProjectAlreadyLinkedError({ projectId });
            }

            const holder =
              yield* projectLinkRepository.findByExternalProject(
                externalProject
              );

            if (Option.isSome(holder)) {
              return yield* new ExternalProjectAlreadyLinkedError({
                projectId: holder.value.projectId,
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
