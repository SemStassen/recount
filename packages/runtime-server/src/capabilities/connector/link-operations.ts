import { makeCommandOperation, WorkspaceActor } from "@recount/kernel";
import type { CommandOperation, WorkspaceWriteOrder } from "@recount/kernel";
import { Context, Effect, Layer } from "effect";

import { ClientLinkRepository } from "./client/client-link-repository.ts";
import { LinkClientCommand, LinkProjectCommand } from "./commands.ts";
import { ProjectLinkRepository } from "./project/project-link-repository.ts";

interface LinkOperationsShape {
  readonly linkClient: CommandOperation<
    typeof LinkClientCommand,
    void,
    WorkspaceWriteOrder
  >;
  readonly linkProject: CommandOperation<
    typeof LinkProjectCommand,
    void,
    WorkspaceWriteOrder
  >;
}

export class LinkOperations extends Context.Service<
  LinkOperations,
  LinkOperationsShape
>()("@recount/runtime-server/connector/LinkOperations") {
  static readonly layer = Layer.effect(
    LinkOperations,
    Effect.gen(function* () {
      const workspaceActor = yield* WorkspaceActor;
      const clientLinkRepository = yield* ClientLinkRepository;
      const projectLinkRepository = yield* ProjectLinkRepository;

      return LinkOperations.of({
        linkClient: makeCommandOperation(
          LinkClientCommand,
          workspaceActor,
          Effect.fn("LinkOperations.linkClient")(function* ({ input }) {
            yield* clientLinkRepository.upsert(input);
          })
        ),
        linkProject: makeCommandOperation(
          LinkProjectCommand,
          workspaceActor,
          Effect.fn("LinkOperations.linkProject")(function* ({ input }) {
            yield* projectLinkRepository.insert(input);
          })
        ),
      });
    })
  );
}
