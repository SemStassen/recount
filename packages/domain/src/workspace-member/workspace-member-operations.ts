import {
  makeCommandOperation,
  Transaction,
  WorkspaceActor,
} from "@recount/kernel";
import type { CommandOperation } from "@recount/kernel";
import { Context, DateTime, Effect, Layer, Option } from "effect";

import {
  StopTimerCommand,
  TimeEntryLookupRepository,
  TimeTrackingOperations,
} from "#time-tracking";

import {
  RemoveWorkspaceMemberCommand,
  UpdateSelfWorkspaceMemberCommand,
} from "./commands.ts";
import { WorkspaceMemberRepository } from "./workspace-member-repository.ts";
import {
  ActiveWorkspaceMember,
  deactivateWorkspaceMember,
  requireCanRemoveWorkspaceMember,
  WorkspaceMember,
} from "./workspace-member.ts";

interface WorkspaceMemberOperationsShape {
  readonly updateSelf: CommandOperation<
    typeof UpdateSelfWorkspaceMemberCommand,
    WorkspaceMember
  >;
  readonly remove: CommandOperation<
    typeof RemoveWorkspaceMemberCommand,
    WorkspaceMember
  >;
}

export class WorkspaceMemberOperations extends Context.Service<
  WorkspaceMemberOperations,
  WorkspaceMemberOperationsShape
>()("@recount/domain/workspace-member/WorkspaceMemberOperations") {
  static readonly layer = Layer.effect(
    WorkspaceMemberOperations,
    Effect.gen(function* () {
      const workspaceMemberRepository = yield* WorkspaceMemberRepository;
      const timeEntryLookupRepository = yield* TimeEntryLookupRepository;
      const timeTrackingOperations = yield* TimeTrackingOperations;
      const transaction = yield* Transaction;
      const workspaceActor = yield* WorkspaceActor;

      return WorkspaceMemberOperations.of({
        updateSelf: makeCommandOperation(
          UpdateSelfWorkspaceMemberCommand,
          workspaceActor,
          Effect.fn("WorkspaceMemberOperations.updateSelf")(function* ({
            input: { patch },
          }) {
            const activeWorkspaceMember =
              yield* workspaceMemberRepository.getActingWorkspaceMember;

            return yield* workspaceMemberRepository.update(
              ActiveWorkspaceMember.make({ ...activeWorkspaceMember, ...patch })
            );
          }, transaction.run)
        ),
        remove: makeCommandOperation(
          RemoveWorkspaceMemberCommand,
          workspaceActor,
          Effect.fn("WorkspaceMemberOperations.remove")(function* ({
            input: { workspaceMemberId, removedAt },
          }) {
            const workspaceMember =
              yield* workspaceMemberRepository.getById(workspaceMemberId);

            if (!WorkspaceMember.guards.active(workspaceMember)) {
              return workspaceMember;
            }

            yield* requireCanRemoveWorkspaceMember({
              actor: workspaceActor,
              workspaceMember,
              activeWorkspaceMembers:
                yield* workspaceMemberRepository.listActive,
            });

            const timer =
              yield* timeEntryLookupRepository.findTimer(workspaceMemberId);

            if (Option.isSome(timer)) {
              yield* timeTrackingOperations
                .stopTimer(
                  StopTimerCommand.make({
                    input: {
                      id: timer.value.id,
                      // Another device may have started it after the remover's clock read removedAt.
                      stoppedAt: DateTime.max(timer.value.startedAt, removedAt),
                    },
                  })
                )
                .pipe(Effect.orDie);
            }

            return yield* workspaceMemberRepository.update(
              deactivateWorkspaceMember(workspaceMember)
            );
          }, transaction.run)
        ),
      });
    })
  );
}
