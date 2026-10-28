import type {
  Workspace,
  WorkspaceNotFoundError,
} from "@recount/domain/workspace";
import {
  WorkspaceLookupRepository,
  WorkspaceOperations,
} from "@recount/domain/workspace";
import type {
  WorkspaceMember,
  WorkspaceMemberNotFoundError,
} from "@recount/domain/workspace-member";
import { WorkspaceMemberOperations } from "@recount/domain/workspace-member";
import { generateUuid, WorkspaceActor } from "@recount/kernel";
import { Context, Effect, Layer } from "effect";

import { WorkspaceMemberQueries } from "#capabilities/workspace-member";

import { FileStorage } from "../../file-storage/file-storage.ts";
import type { AvatarImage, SetAvatarCommand } from "./commands.ts";

interface AvatarOperationsShape {
  readonly setWorkspaceAvatar: (
    command: SetAvatarCommand
  ) => Effect.Effect<Workspace, WorkspaceNotFoundError>;
  readonly setSelfAvatar: (
    command: SetAvatarCommand
  ) => Effect.Effect<WorkspaceMember, WorkspaceMemberNotFoundError>;
}

export class AvatarOperations extends Context.Service<
  AvatarOperations,
  AvatarOperationsShape
>()("@recount/runtime-server/AvatarOperations") {
  static readonly layer = Layer.effect(
    AvatarOperations,
    Effect.gen(function* () {
      const actor = yield* WorkspaceActor;
      const fileStorage = yield* FileStorage;
      const workspaceLookupRepository = yield* WorkspaceLookupRepository;
      const workspaceOperations = yield* WorkspaceOperations;
      const workspaceMemberQueries = yield* WorkspaceMemberQueries;
      const workspaceMemberOperations = yield* WorkspaceMemberOperations;

      // Each upload gets a new key, so clients can cache an avatar forever.
      const store = Effect.fn("AvatarOperations.store")(function* (
        image: AvatarImage | null
      ) {
        if (image === null) {
          return null;
        }

        const key = `${actor.workspaceId}/${generateUuid()}`;

        yield* fileStorage.put(key, image);

        return key;
      });

      const deletePrevious = Effect.fn("AvatarOperations.deletePrevious")(
        function* (key: string | null) {
          if (key !== null) {
            yield* fileStorage.delete(key);
          }
        }
      );

      return AvatarOperations.of({
        setWorkspaceAvatar: Effect.fn("AvatarOperations.setWorkspaceAvatar")(
          function* ({ image }) {
            const previous = yield* workspaceLookupRepository.getById(
              actor.workspaceId
            );

            const workspace = yield* workspaceOperations.update({
              avatarKey: yield* store(image),
            });

            yield* deletePrevious(previous.avatarKey);

            return workspace;
          }
        ),
        setSelfAvatar: Effect.fn("AvatarOperations.setSelfAvatar")(function* ({
          image,
        }) {
          const previous = yield* workspaceMemberQueries.getById(
            actor.workspaceMemberId
          );

          const member = yield* workspaceMemberOperations.updateSelf({
            avatarKey: yield* store(image),
          });

          yield* deletePrevious(previous.avatarKey);

          return member;
        }),
      });
    })
  );
}
