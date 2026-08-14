import { Authorization, Permissions } from "@recount/authorization";
import { Database } from "@recount/db";
import { WorkspaceContext } from "@recount/protocol";
import {
  CreateTimeEntry,
  DeleteTimeEntry,
  StartTimer,
  StopTimer,
  TimeTrackingCommands,
  UpdateTimeEntry,
} from "@recount/time-tracking";
import type { TimeRecordScope } from "@recount/time-tracking";
import { Context, Effect, Layer, Schema } from "effect";

export class TimeTrackingOperations extends Context.Service<TimeTrackingOperations>()(
  "@recount/runtime-server/TimeTrackingOperations",
  {
    make: Effect.gen(function* () {
      const authorization = yield* Authorization;
      const database = yield* Database;
      const commands = yield* TimeTrackingCommands;

      const executeCommand = <
        Command,
        Encoded,
        DecodingServices,
        Success,
        Failure,
        Requirements,
      >({
        schema,
        payload,
        execute,
      }: {
        readonly schema: Schema.Codec<Command, Encoded, DecodingServices>;
        readonly payload: Encoded;
        readonly execute: (params: {
          readonly scope: TimeRecordScope;
          readonly command: Command;
        }) => Effect.Effect<Success, Failure, Requirements>;
      }) =>
        Effect.gen(function* () {
          const workspace = yield* WorkspaceContext;
          const command = yield* Schema.decodeEffect(schema)(payload);

          yield* authorization.require({
            permission: Permissions.TimeTracking.ManageOwn,
            role: workspace.workspaceMember.role,
          });

          return yield* database.withTransaction(
            execute({
              scope: {
                workspaceId: workspace.workspace.id,
                workspaceMemberId: workspace.workspaceMember.id,
              },
              command,
            })
          );
        });

      return {
        startTimer: (payload: typeof StartTimer.Command.Encoded) =>
          executeCommand({
            schema: StartTimer.Command,
            payload,
            execute: (params) => commands.startTimer(params),
          }),
        stopTimer: (payload: typeof StopTimer.Command.Encoded) =>
          executeCommand({
            schema: StopTimer.Command,
            payload,
            execute: (params) => commands.stopTimer(params),
          }),
        createTimeEntry: (payload: typeof CreateTimeEntry.Command.Encoded) =>
          executeCommand({
            schema: CreateTimeEntry.Command,
            payload,
            execute: (params) => commands.createTimeEntry(params),
          }),
        updateTimeEntry: (payload: typeof UpdateTimeEntry.Command.Encoded) =>
          executeCommand({
            schema: UpdateTimeEntry.Command,
            payload,
            execute: (params) => commands.updateTimeEntry(params),
          }),
        deleteTimeEntry: (payload: typeof DeleteTimeEntry.Command.Encoded) =>
          executeCommand({
            schema: DeleteTimeEntry.Command,
            payload,
            execute: (params) => commands.deleteTimeEntry(params),
          }),
      } as const;
    }),
  }
) {
  static readonly layer = Layer.effect(
    TimeTrackingOperations,
    TimeTrackingOperations.make
  );
}
