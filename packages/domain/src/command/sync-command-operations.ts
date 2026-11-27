import type { WorkspaceSyncOperation } from "@recount/kernel";
import { Context, Effect, Layer } from "effect";

import { ActivitySyncOperations } from "#activity/operations";
import { BillingSyncOperations } from "#billing/operations";
import { BudgetSyncOperations } from "#budget/operations";
import { ClientSyncOperations } from "#client/operations";
import { ProjectSyncOperations } from "#project/operations";
import { SpendSyncOperations } from "#spend/operations";
import { TimeEntrySyncOperations } from "#time-entry/operations";
import { WorkspaceMemberSyncOperations } from "#workspace-member/operations";
import { WorkspaceSyncOperations } from "#workspace/operations";

import type {
  SyncCommand,
  SyncCommands,
  SyncCommandTag,
} from "./sync-command.ts";
import type {
  CommandRejectionOf,
  CommandResultOf,
} from "./workspace-command.ts";

/**
 * One Operation for each Sync Command. Each is a `WorkspaceSyncOperation`, so it checks the
 * Command's access and fails only with the rejections its Command declares.
 */
type WorkspaceSyncOperationsByTag = {
  readonly [Tag in SyncCommandTag]: WorkspaceSyncOperation<SyncCommands[Tag]>;
};

interface SyncCommandOperationsShape {
  readonly apply: <Command extends SyncCommand>(
    command: Command
  ) => Effect.Effect<CommandResultOf<Command>, CommandRejectionOf<Command>>;
}

export class SyncCommandOperations extends Context.Service<
  SyncCommandOperations,
  SyncCommandOperationsShape
>()("@recount/domain/command/SyncCommandOperations") {
  static readonly layer = Layer.effect(
    SyncCommandOperations,
    Effect.gen(function* () {
      const operations: WorkspaceSyncOperationsByTag = {
        ...(yield* ActivitySyncOperations),
        ...(yield* BillingSyncOperations),
        ...(yield* BudgetSyncOperations),
        ...(yield* ClientSyncOperations),
        ...(yield* ProjectSyncOperations),
        ...(yield* SpendSyncOperations),
        ...(yield* TimeEntrySyncOperations),
        ...(yield* WorkspaceSyncOperations),
        ...(yield* WorkspaceMemberSyncOperations),
      };

      const applyTagged = <Tag extends SyncCommandTag>(
        tag: Tag,
        command: SyncCommands[Tag]["Type"]
      ) => operations[tag](command);

      return SyncCommandOperations.of({
        apply: (command) =>
          applyTagged(command._tag, command).pipe(
            Effect.withSpan("SyncCommandOperations.apply")
          ),
      });
    })
  );
}
