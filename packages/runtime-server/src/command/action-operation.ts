import type { SyncCommands } from "@recount/domain/sync";
import type {
  CommandRejection,
  CommandSchema,
  WorkspaceActorShape,
  WorkspacePermission,
} from "@recount/kernel";
import { Effect } from "effect";
import type { Schema } from "effect";

/**
 * Dispatches only the Sync Commands that these permissions cover. A nested rejection is a defect
 * so an Action cannot catch it and commit a logged-but-unapplied Command.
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
interface ActionContext<Command extends CommandSchema> {
  readonly dispatch: DispatchWithin<Command["access"]["permissions"][number]>;
  /**
   * Runs `effect` at most once, after the transaction committed, and never on a replay: a crash
   * between the commit and `effect` loses it, and a retry then answers the stored result. Its
   * failure is logged and does not fail the Command.
   */
  readonly afterCommit: (effect: Effect.Effect<void>) => Effect.Effect<void>;
}

/** The `apply` phase of an Action whose `prepare` phase already ran. */
type PreparedAction<Command extends CommandSchema> = (
  context: ActionContext<Command>
) => Effect.Effect<Command["success"]["Type"], CommandRejection<Command>>;

const ActionOperationTypeId: unique symbol = Symbol.for(
  "@recount/runtime-server/ActionOperation"
);

/**
 * The Operation that runs one Action. Only `makeActionOperation` builds one, so it always checks
 * the Command's access before `prepare`. Calling it authorizes and prepares; only the dispatcher
 * runs the `apply` it returns, inside the Workspace transaction.
 */
export interface ActionOperation<Command extends CommandSchema> {
  (
    command: Command["Type"]
  ): Effect.Effect<PreparedAction<Command>, CommandRejection<Command>>;
  readonly [ActionOperationTypeId]: Command;
}

/**
 * What `apply` gets when the Action has a `prepare` phase. An `apply` written with `Effect.fn`
 * annotates its context with this type, because TypeScript cannot infer `Prepared` through it.
 */
export type PreparedActionContext<
  Command extends CommandSchema,
  Prepared,
> = ActionContext<Command> & { readonly prepared: Prepared };

interface PreparingPhases<Command extends CommandSchema, Prepared, Rejection> {
  /**
   * Runs before and outside the Workspace transaction, for slow reads. A Command changes Workspace
   * data; `prepare` only reads, external reads included, and must be safe to run more than once,
   * because two deliveries of one envelope can both run it before either applies.
   */
  readonly prepare: (
    command: Command["Type"]
  ) => Effect.Effect<Prepared, Rejection>;
  /** Runs inside the transaction. Its result is the Command's `success`, which the log stores. */
  readonly apply: (
    command: Command["Type"],
    context: PreparedActionContext<Command, Prepared>
  ) => Effect.Effect<Command["success"]["Type"], Rejection>;
}

interface ApplyingPhase<Command extends CommandSchema, Rejection> {
  readonly prepare?: never;
  readonly apply: (
    command: Command["Type"],
    context: ActionContext<Command>
  ) => Effect.Effect<Command["success"]["Type"], Rejection>;
}

type ActionCommandSchema<
  AccessRejects extends ReadonlyArray<Schema.Top>,
  Rejects extends ReadonlyArray<Schema.Top>,
> = CommandSchema<AccessRejects, Rejects> & { readonly lane: "action" };

/**
 * `AccessRejects` and `Rejects` are inferred next to `Command`, so the two sources of a rejection
 * keep their exact types inside the phases, as in `makeSyncOperation`.
 */
export function makeActionOperation<
  AccessRejects extends ReadonlyArray<Schema.Top>,
  Rejects extends ReadonlyArray<Schema.Top>,
  Command extends ActionCommandSchema<AccessRejects, Rejects>,
  Prepared,
>(
  command: Command & CommandSchema<AccessRejects, Rejects>,
  actor: WorkspaceActorShape,
  phases: PreparingPhases<
    Command,
    Prepared,
    AccessRejects[number]["Type"] | Rejects[number]["Type"]
  >
): ActionOperation<Command>;
export function makeActionOperation<
  AccessRejects extends ReadonlyArray<Schema.Top>,
  Rejects extends ReadonlyArray<Schema.Top>,
  Command extends ActionCommandSchema<AccessRejects, Rejects>,
>(
  command: Command & CommandSchema<AccessRejects, Rejects>,
  actor: WorkspaceActorShape,
  phases: ApplyingPhase<
    Command,
    AccessRejects[number]["Type"] | Rejects[number]["Type"]
  >
): ActionOperation<Command>;
export function makeActionOperation<
  AccessRejects extends ReadonlyArray<Schema.Top>,
  Rejects extends ReadonlyArray<Schema.Top>,
  Command extends ActionCommandSchema<AccessRejects, Rejects>,
  Prepared,
>(
  command: Command & CommandSchema<AccessRejects, Rejects>,
  actor: WorkspaceActorShape,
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
): ActionOperation<Command> {
  return Object.assign(
    (input: Command["Type"]) =>
      Effect.gen(function* () {
        yield* command.access.authorize(actor);

        if (phases.prepare === undefined) {
          const { apply } = phases;

          return (context: ActionContext<Command>) =>
            apply(input, context).pipe(Effect.withSpan(`${command.tag}.apply`));
        }

        const { apply } = phases;

        const prepared = yield* phases
          .prepare(input)
          .pipe(Effect.withSpan(`${command.tag}.prepare`));

        return (context: ActionContext<Command>) =>
          apply(input, { ...context, prepared }).pipe(
            Effect.withSpan(`${command.tag}.apply`)
          );
      }),
    { [ActionOperationTypeId]: command }
  );
}

/** The Operations of one module of Actions, each under its Command's tag. */
export type ActionOperations<Commands extends Record<string, CommandSchema>> = {
  readonly [Name in keyof Commands as Commands[Name]["tag"]]: ActionOperation<
    Commands[Name]
  >;
};
