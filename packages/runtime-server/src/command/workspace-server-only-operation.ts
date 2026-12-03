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
 * so a Server-only Command cannot catch it and commit partial work.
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

interface WorkspaceServerOnlyContext<Command extends WorkspaceCommandSchema> {
  readonly dispatch: DispatchWithin<Command["access"]["permissions"][number]>;
}

interface PreparedWorkspaceServerOnlyCommand<
  Command extends WorkspaceCommandSchema,
> {
  readonly apply: (
    context: WorkspaceServerOnlyContext<Command>
  ) => Effect.Effect<Command["success"]["Type"], CommandRejection<Command>>;
  readonly responseExpiresAt?: DateTime.Utc | undefined;
}

const WorkspaceServerOnlyOperationTypeId: unique symbol = Symbol.for(
  "@recount/runtime-server/WorkspaceServerOnlyOperation"
);

/**
 * The Operation that runs one Server-only Command. Only `makeWorkspaceServerOnlyOperation` builds one, so it always
 * checks the Command's access against the `WorkspaceActor` of its layer before running. Single-phase
 * Server-only Commands carry `apply` directly; two-phase Server-only Commands carry `prepare`, which runs outside the
 * Workspace transaction and returns `apply` for the dispatcher to run inside it.
 */
export type WorkspaceServerOnlyOperation<
  Command extends WorkspaceCommandSchema,
> =
  | {
      readonly apply: (
        command: Command["Type"],
        context: WorkspaceServerOnlyContext<Command>
      ) => Effect.Effect<Command["success"]["Type"], CommandRejection<Command>>;
      readonly prepare?: never;
      readonly [WorkspaceServerOnlyOperationTypeId]: Command;
    }
  | {
      readonly prepare: (
        command: Command["Type"]
      ) => Effect.Effect<
        PreparedWorkspaceServerOnlyCommand<Command>,
        CommandRejection<Command>
      >;
      readonly apply?: never;
      readonly [WorkspaceServerOnlyOperationTypeId]: Command;
    };

type PreparedWorkspaceServerOnlyContext<
  Command extends WorkspaceCommandSchema,
  Prepared,
> = WorkspaceServerOnlyContext<Command> & { readonly prepared: Prepared };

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
  readonly apply: (
    command: Command["Type"],
    context: PreparedWorkspaceServerOnlyContext<Command, Prepared>
  ) => Effect.fn.Return<Command["success"]["Type"], Rejection>;
}

interface ApplyingPhase<Command extends WorkspaceCommandSchema, Rejection> {
  readonly prepare?: never;
  readonly apply: (
    command: Command["Type"],
    context: WorkspaceServerOnlyContext<Command>
  ) => Effect.fn.Return<Command["success"]["Type"], Rejection>;
}

type ServerOnlyCommandSchema<
  AccessRejects extends ReadonlyArray<Schema.Top>,
  Rejects extends ReadonlyArray<Schema.Top>,
> = WorkspaceCommandSchema<AccessRejects, Rejects> & {
  readonly lane: "server-only";
};

/**
 * `AccessRejects` and `Rejects` are inferred next to `Command`, so the two sources of a rejection
 * keep their exact types inside the phases, as in `makeWorkspaceSyncOperation`.
 */
export function makeWorkspaceServerOnlyOperation<
  AccessRejects extends ReadonlyArray<Schema.Top>,
  Rejects extends ReadonlyArray<Schema.Top>,
  Command extends ServerOnlyCommandSchema<AccessRejects, Rejects>,
  Prepared,
>(
  command: Command & WorkspaceCommandSchema<AccessRejects, Rejects>,
  phases: PreparingPhases<
    Command,
    Prepared,
    AccessRejects[number]["Type"] | Rejects[number]["Type"]
  >
): Effect.Effect<WorkspaceServerOnlyOperation<Command>, never, WorkspaceActor>;
export function makeWorkspaceServerOnlyOperation<
  AccessRejects extends ReadonlyArray<Schema.Top>,
  Rejects extends ReadonlyArray<Schema.Top>,
  Command extends ServerOnlyCommandSchema<AccessRejects, Rejects>,
>(
  command: Command & WorkspaceCommandSchema<AccessRejects, Rejects>,
  phases: ApplyingPhase<
    Command,
    AccessRejects[number]["Type"] | Rejects[number]["Type"]
  >
): Effect.Effect<WorkspaceServerOnlyOperation<Command>, never, WorkspaceActor>;
export function makeWorkspaceServerOnlyOperation<
  AccessRejects extends ReadonlyArray<Schema.Top>,
  Rejects extends ReadonlyArray<Schema.Top>,
  Command extends ServerOnlyCommandSchema<AccessRejects, Rejects>,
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
): Effect.Effect<WorkspaceServerOnlyOperation<Command>, never, WorkspaceActor> {
  const applySpan = `Operation.${command.tag}.apply`;

  return Effect.gen(function* () {
    const workspaceActor = yield* WorkspaceActor;

    if (phases.prepare === undefined) {
      const apply = Effect.fn(applySpan)(phases.apply);

      return {
        apply: Effect.fnUntraced(function* (
          input: Command["Type"],
          context: WorkspaceServerOnlyContext<Command>
        ) {
          yield* command.access.authorize(workspaceActor);

          return yield* apply(input, context);
        }),
        [WorkspaceServerOnlyOperationTypeId]: command,
      };
    }

    const prepare = Effect.fn(`Operation.${command.tag}.prepare`)(
      phases.prepare
    );

    const apply = Effect.fn(applySpan)(phases.apply);

    return {
      prepare: Effect.fnUntraced(function* (input: Command["Type"]) {
        yield* command.access.authorize(workspaceActor);

        const prepared = yield* prepare(input);

        return {
          apply: (context: WorkspaceServerOnlyContext<Command>) =>
            apply(input, { ...context, prepared }),
          responseExpiresAt: phases.responseExpiresAt?.(prepared),
        };
      }),
      [WorkspaceServerOnlyOperationTypeId]: command,
    };
  });
}

export type WorkspaceServerOnlyOperationsOf<
  Commands extends Record<string, WorkspaceCommandSchema>,
> = {
  readonly [
    Name in keyof Commands as Commands[Name]["tag"]
  ]: WorkspaceServerOnlyOperation<Commands[Name]>;
};
