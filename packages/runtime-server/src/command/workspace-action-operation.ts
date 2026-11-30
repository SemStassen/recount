import type { SyncCommands } from "@recount/domain/command";
import type {
  CommandRejection,
  WorkspaceCommandSchema,
  WorkspacePermission,
} from "@recount/kernel";
import { WorkspaceActor } from "@recount/kernel";
import { Effect } from "effect";
import type { DateTime, Schema } from "effect";

/**
 * Dispatches only the Sync Commands that these permissions cover. A nested rejection is a defect
 * so an Action cannot catch it and commit partial work.
 */
export type DispatchWithin<Permission extends WorkspacePermission> = <
  Command extends PermittedSyncCommand<Permission>,
>(
  command: Command
) => Effect.Effect<void>;

type PermittedSyncCommand<Permission extends WorkspacePermission> = {
  [
    Tag in keyof SyncCommands
  ]: SyncCommands[Tag]["access"]["permissions"][number] extends Permission
    ? SyncCommands[Tag]["Type"]
    : never;
}[keyof SyncCommands];

/** What the dispatcher gives an Action's `apply`, inside its Workspace transaction. */
interface WorkspaceActionContext<Command extends WorkspaceCommandSchema> {
  readonly dispatch: DispatchWithin<Command["access"]["permissions"][number]>;
}

/** The `apply` phase of an Action whose `prepare` phase already ran. */
interface PreparedWorkspaceAction<Command extends WorkspaceCommandSchema> {
  readonly apply: (
    context: WorkspaceActionContext<Command>
  ) => Effect.Effect<Command["success"]["Type"], CommandRejection<Command>>;
  readonly responseExpiresAt?: DateTime.Utc | undefined;
}

const WorkspaceActionOperationTypeId: unique symbol = Symbol.for(
  "@recount/runtime-server/WorkspaceActionOperation"
);

/**
 * The Operation that runs one Action. Only `makeWorkspaceActionOperation` builds one, so it always
 * checks the Command's access against the `WorkspaceActor` of its layer before `prepare`. Calling
 * it authorizes and prepares; only the dispatcher runs the `apply` it returns, inside the Workspace
 * transaction.
 */
export interface WorkspaceActionOperation<
  Command extends WorkspaceCommandSchema,
> {
  (
    command: Command["Type"]
  ): Effect.Effect<PreparedWorkspaceAction<Command>, CommandRejection<Command>>;
  readonly [WorkspaceActionOperationTypeId]: Command;
}

/** What `apply` gets when the Action has a `prepare` phase. */
type PreparedWorkspaceActionContext<
  Command extends WorkspaceCommandSchema,
  Prepared,
> = WorkspaceActionContext<Command> & { readonly prepared: Prepared };

interface PreparingPhases<
  Command extends WorkspaceCommandSchema,
  Prepared,
  Rejection,
> {
  /**
   * Runs before and outside the Workspace transaction, for slow reads. A Command changes Workspace
   * data; `prepare` only reads, external reads included, and must be safe to run more than once,
   * because two deliveries of one envelope can both run it before either applies.
   */
  readonly prepare: (
    command: Command["Type"]
  ) => Effect.fn.Return<Prepared, Rejection>;
  readonly responseExpiresAt?: (prepared: Prepared) => DateTime.Utc;
  /** Runs inside the transaction. Its result is the Command's `success`, which `idempotent_responses` stores. */
  readonly apply: (
    command: Command["Type"],
    context: PreparedWorkspaceActionContext<Command, Prepared>
  ) => Effect.fn.Return<Command["success"]["Type"], Rejection>;
}

interface ApplyingPhase<Command extends WorkspaceCommandSchema, Rejection> {
  readonly prepare?: never;
  readonly apply: (
    command: Command["Type"],
    context: WorkspaceActionContext<Command>
  ) => Effect.fn.Return<Command["success"]["Type"], Rejection>;
}

type ActionCommandSchema<
  AccessRejects extends ReadonlyArray<Schema.Top>,
  Rejects extends ReadonlyArray<Schema.Top>,
> = WorkspaceCommandSchema<AccessRejects, Rejects> & {
  readonly lane: "action";
};

/**
 * `AccessRejects` and `Rejects` are inferred next to `Command`, so the two sources of a rejection
 * keep their exact types inside the phases, as in `makeWorkspaceSyncOperation`.
 */
export function makeWorkspaceActionOperation<
  AccessRejects extends ReadonlyArray<Schema.Top>,
  Rejects extends ReadonlyArray<Schema.Top>,
  Command extends ActionCommandSchema<AccessRejects, Rejects>,
  Prepared,
>(
  command: Command & WorkspaceCommandSchema<AccessRejects, Rejects>,
  phases: PreparingPhases<
    Command,
    Prepared,
    AccessRejects[number]["Type"] | Rejects[number]["Type"]
  >
): Effect.Effect<WorkspaceActionOperation<Command>, never, WorkspaceActor>;
export function makeWorkspaceActionOperation<
  AccessRejects extends ReadonlyArray<Schema.Top>,
  Rejects extends ReadonlyArray<Schema.Top>,
  Command extends ActionCommandSchema<AccessRejects, Rejects>,
>(
  command: Command & WorkspaceCommandSchema<AccessRejects, Rejects>,
  phases: ApplyingPhase<
    Command,
    AccessRejects[number]["Type"] | Rejects[number]["Type"]
  >
): Effect.Effect<WorkspaceActionOperation<Command>, never, WorkspaceActor>;
export function makeWorkspaceActionOperation<
  AccessRejects extends ReadonlyArray<Schema.Top>,
  Rejects extends ReadonlyArray<Schema.Top>,
  Command extends ActionCommandSchema<AccessRejects, Rejects>,
  Prepared,
>(
  command: Command & WorkspaceCommandSchema<AccessRejects, Rejects>,
  phases:
    | PreparingPhases<
        Command,
        Prepared,
        AccessRejects[number]["Type"] | Rejects[number]["Type"]
      >
    | ApplyingPhase<
        Command,
        AccessRejects[number]["Type"] | Rejects[number]["Type"]
      >
): Effect.Effect<WorkspaceActionOperation<Command>, never, WorkspaceActor> {
  const applySpan = `Operation.${command.tag}.apply`;

  return Effect.gen(function* () {
    const workspaceActor = yield* WorkspaceActor;

    if (phases.prepare === undefined) {
      const apply = Effect.fn(applySpan)(phases.apply);

      return Object.assign(
        Effect.fnUntraced(function* (input: Command["Type"]) {
          yield* command.access.authorize(workspaceActor);

          return {
            apply: (context: WorkspaceActionContext<Command>) =>
              apply(input, context),
          };
        }),
        { [WorkspaceActionOperationTypeId]: command }
      );
    }

    const prepare = Effect.fn(`Operation.${command.tag}.prepare`)(
      phases.prepare
    );

    const apply = Effect.fn(applySpan)(phases.apply);

    return Object.assign(
      Effect.fnUntraced(function* (input: Command["Type"]) {
        yield* command.access.authorize(workspaceActor);

        const prepared = yield* prepare(input);

        return {
          apply: (context: WorkspaceActionContext<Command>) =>
            apply(input, { ...context, prepared }),
          responseExpiresAt: phases.responseExpiresAt?.(prepared),
        };
      }),
      { [WorkspaceActionOperationTypeId]: command }
    );
  });
}

/** The Operations of one module of Actions, each under its Command's tag. */
export type WorkspaceActionOperationsOf<
  Commands extends Record<string, WorkspaceCommandSchema>,
> = {
  readonly [
    Name in keyof Commands as Commands[Name]["tag"]
  ]: WorkspaceActionOperation<Commands[Name]>;
};
