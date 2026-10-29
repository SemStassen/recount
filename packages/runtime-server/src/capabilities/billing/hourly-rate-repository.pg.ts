import { Database, hourlyRatesTable } from "@recount/db";
import {
  HourlyRateRepository,
  HourlyRateRow,
  hourlyRateTargetColumns,
} from "@recount/domain/billing/ports";
import { ProjectId, WorkspaceActor, WorkspaceMemberId } from "@recount/kernel";
import { and, eq, isNull } from "drizzle-orm";
import { Effect, Layer, Schema } from "effect";
import { SqlSchema } from "effect/sql";

const TargetColumns = Schema.Struct({
  projectId: Schema.NullOr(ProjectId),
  workspaceMemberId: Schema.NullOr(WorkspaceMemberId),
});

type TargetColumns = typeof TargetColumns.Encoded;

export const hourlyRateRepositoryPgLayer = Layer.effect(
  HourlyRateRepository,
  Effect.gen(function* () {
    const database = yield* Database;
    const workspaceActor = yield* WorkspaceActor;

    const targetIs = ({ projectId, workspaceMemberId }: TargetColumns) =>
      and(
        eq(hourlyRatesTable.workspaceId, workspaceActor.workspaceId),
        projectId === null
          ? isNull(hourlyRatesTable.projectId)
          : eq(hourlyRatesTable.projectId, projectId),
        workspaceMemberId === null
          ? isNull(hourlyRatesTable.workspaceMemberId)
          : eq(hourlyRatesTable.workspaceMemberId, workspaceMemberId)
      );

    const findHourlyRate = SqlSchema.findOneOption({
      Request: TargetColumns,
      Result: HourlyRateRow,
      execute: (target) =>
        database.drizzle
          .select()
          .from(hourlyRatesTable)
          .where(targetIs(target))
          .limit(1)
          .for("no key update")
          .execute(),
    });

    const insertHourlyRate = SqlSchema.findOne({
      Request: HourlyRateRow,
      Result: HourlyRateRow,
      execute: (row) =>
        database.drizzle
          .insert(hourlyRatesTable)
          .values({ ...row, workspaceId: workspaceActor.workspaceId })
          .returning()
          .execute(),
    });

    const updateHourlyRate = SqlSchema.findOne({
      Request: HourlyRateRow,
      Result: HourlyRateRow,
      execute: (row) =>
        database.drizzle
          .update(hourlyRatesTable)
          .set({ amount: row.amount })
          .where(targetIs(row))
          .returning()
          .execute(),
    });

    const deleteHourlyRate = SqlSchema.void({
      Request: TargetColumns,
      execute: (target) =>
        database.drizzle
          .delete(hourlyRatesTable)
          .where(targetIs(target))
          .execute(),
    });

    return HourlyRateRepository.of({
      findByTarget: Effect.fn("HourlyRateRepository.findByTarget")(
        function* (target) {
          return yield* findHourlyRate(hourlyRateTargetColumns(target)).pipe(
            Effect.orDie
          );
        }
      ),
      insert: Effect.fn("HourlyRateRepository.insert")(function* (hourlyRate) {
        return yield* insertHourlyRate(hourlyRate).pipe(Effect.orDie);
      }),
      update: Effect.fn("HourlyRateRepository.update")(function* (hourlyRate) {
        return yield* updateHourlyRate(hourlyRate).pipe(Effect.orDie);
      }),
      delete: Effect.fn("HourlyRateRepository.delete")(function* (hourlyRate) {
        return yield* deleteHourlyRate(
          hourlyRateTargetColumns(hourlyRate.target)
        ).pipe(Effect.orDie);
      }),
    });
  })
);
