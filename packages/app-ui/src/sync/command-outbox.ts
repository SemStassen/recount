import { makeCommandEnvelope } from "@recount/domain/command";
import type {
  CommandEnvelopeOf,
  CommandRejectionOf,
  CommandResult,
} from "@recount/domain/command";
import { isDeclaredSyncCommandRejection } from "@recount/domain/sync";
import type { SyncCommand } from "@recount/domain/sync";
import { CommandConflictError } from "@recount/kernel";
import type { WorkspaceId } from "@recount/kernel";
import { UnappliedOutcome, UnknownRejection } from "@recount/protocol/rpc/sync";
import type { CommandOutcome } from "@recount/protocol/rpc/sync";
import {
  Array,
  Context,
  Duration,
  Effect,
  Layer,
  Predicate,
  Schema,
  Semaphore,
} from "effect";
import type { Cause } from "effect";
import { AtomRegistry } from "effect/reactivity";

import { workspaceHeaders } from "#atoms/workspace-rpc.ts";

import { isRetryableCommandFailure } from "./is-retryable-command-failure.ts";
import { retryUnlessDesktopOutdated } from "./retry-unless-desktop-outdated.ts";
import { SyncPushClient } from "./sync-push-client.ts";
import type { SyncPushFailure } from "./sync-push-client.ts";

export type PushCommandFailure<Command extends SyncCommand> =
  | CommandRejectionOf<Command>
  | UnknownRejection
  | CommandConflictError
  | SyncPushFailure
  | Cause.TimeoutError;

/** The result of each Command of a group, at the Command's position. */
export type SyncCommandResults<
  Commands extends Array.NonEmptyReadonlyArray<SyncCommand>,
> = {
  readonly [Index in keyof Commands]: CommandResult<Commands[Index]>;
};

const pushTimeout = Duration.seconds(10);

// The server answers each pushed Command at its position, and `Applied` under the Command's tag.
const answers = (
  { commandId, command }: CommandEnvelopeOf<SyncCommand>,
  outcome: CommandOutcome
) =>
  outcome.commandId === commandId &&
  (Schema.is(UnappliedOutcome)(outcome) ||
    Predicate.isTagged(command, outcome.tag));

interface CommandOutboxShape {
  /**
   * Pushes the Commands as one group, after the earlier groups of their Workspace, and answers
   * with the result of each Command. The group applies all or none, and fails with the failure of
   * the Command that stopped it. A push whose outcome is unknown or whose Workspace was busy goes
   * again with the same group before the next group of that Workspace goes.
   */
  readonly push: <Commands extends Array.NonEmptyReadonlyArray<SyncCommand>>(
    workspaceId: WorkspaceId,
    commands: Commands
  ) => Effect.Effect<
    SyncCommandResults<Commands>,
    PushCommandFailure<Commands[number]>
  >;
}

export class CommandOutbox extends Context.Service<
  CommandOutbox,
  CommandOutboxShape
>()("@recount/app-ui/CommandOutbox") {
  static readonly layer = Layer.effect(
    CommandOutbox,
    Effect.gen(function* () {
      const syncPushClient = yield* SyncPushClient;
      const atomRegistry = yield* AtomRegistry.AtomRegistry;

      const workspaceLocks = new Map<WorkspaceId, Semaphore.Semaphore>();

      const lockForWorkspace = (
        workspaceId: WorkspaceId
      ): Semaphore.Semaphore => {
        const existing = workspaceLocks.get(workspaceId);

        if (existing !== undefined) {
          return existing;
        }

        const created = Semaphore.makeUnsafe(1);
        workspaceLocks.set(workspaceId, created);

        return created;
      };

      const deliverOnce = Effect.fnUntraced(function* <
        Command extends SyncCommand,
      >(
        workspaceId: WorkspaceId,
        group: Array.NonEmptyReadonlyArray<CommandEnvelopeOf<Command>>
      ): Effect.fn.Return<ReadonlyArray<unknown>, PushCommandFailure<Command>> {
        const outcomes = yield* syncPushClient.push(
          { groups: [group] },
          { headers: workspaceHeaders(workspaceId) }
        );

        const paired = Array.zip(group, outcomes);

        if (
          outcomes.length !== group.length ||
          paired.some(([envelope, outcome]) => !answers(envelope, outcome))
        ) {
          return yield* Effect.die(
            new Error("Sync push response did not match the pushed Commands.")
          );
        }

        const results: Array<unknown> = [];

        for (const [{ command }, outcome] of paired) {
          if (!Schema.is(UnappliedOutcome)(outcome)) {
            results.push(outcome.result);

            continue;
          }

          if (UnappliedOutcome.isAnyOf(["NotApplied"])(outcome)) {
            continue;
          }

          if (UnappliedOutcome.isAnyOf(["Conflict"])(outcome)) {
            return yield* new CommandConflictError({
              commandId: outcome.commandId,
            });
          }

          if (Schema.is(UnknownRejection)(outcome.error)) {
            return yield* outcome.error;
          }

          if (!isDeclaredSyncCommandRejection(command, outcome.error)) {
            return yield* new UnknownRejection({ tag: outcome.error._tag });
          }

          const rejection: Effect.Effect<
            never,
            CommandRejectionOf<Command>
          > = Effect.fail(outcome.error);

          return yield* rejection;
        }

        if (results.length !== group.length) {
          return yield* Effect.die(
            new Error("Sync push answered a group that no Command stopped.")
          );
        }

        return results;
      });

      const deliverUntilKnown = <Command extends SyncCommand>(
        workspaceId: WorkspaceId,
        group: Array.NonEmptyReadonlyArray<CommandEnvelopeOf<Command>>
      ): Effect.Effect<ReadonlyArray<unknown>, PushCommandFailure<Command>> =>
        retryUnlessDesktopOutdated(
          deliverOnce(workspaceId, group).pipe(Effect.timeout(pushTimeout)),
          { isRetryable: isRetryableCommandFailure, atomRegistry }
        );

      const pushGroup = Effect.fn("CommandOutbox.push")(function* <
        Command extends SyncCommand,
      >(
        workspaceId: WorkspaceId,
        commands: Array.NonEmptyReadonlyArray<Command>
      ): Effect.fn.Return<ReadonlyArray<unknown>, PushCommandFailure<Command>> {
        const envelopes = Array.map(commands, makeCommandEnvelope);
        const lock = lockForWorkspace(workspaceId);

        return yield* lock.withPermits(1)(
          deliverUntilKnown(workspaceId, envelopes).pipe(
            Effect.tapDefect((defect) =>
              Effect.logError("Command push failed unexpectedly", defect).pipe(
                Effect.annotateLogs({
                  commandTags: envelopes.map(({ command }) => command._tag),
                  commandIds: envelopes.map(({ commandId }) => commandId),
                })
              )
            )
          )
        );
      });

      function push<Commands extends Array.NonEmptyReadonlyArray<SyncCommand>>(
        workspaceId: WorkspaceId,
        commands: Commands
      ): Effect.Effect<
        SyncCommandResults<Commands>,
        PushCommandFailure<Commands[number]>
      >;
      function push(
        workspaceId: WorkspaceId,
        commands: Array.NonEmptyReadonlyArray<SyncCommand>
      ): Effect.Effect<unknown, unknown> {
        return pushGroup(workspaceId, commands);
      }

      return CommandOutbox.of({ push });
    })
  );
}
