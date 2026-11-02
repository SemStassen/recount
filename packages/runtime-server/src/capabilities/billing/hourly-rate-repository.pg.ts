import { Database, hourlyRatesTable } from "@recount/db";
import {
  HourlyRateRepository,
  HourlyRateRow,
  hourlyRateTargetColumns,
} from "@recount/domain/billing/ports";
import { ClientId, ProjectId, WorkspaceActor } from "@recount/kernel";
import { and, eq, isNull } from "drizzle-orm";
import { Effect, Layer, Schema } from "effect";
import { SqlSchema } from "effect/sql";

const TargetColumns = Schema.Struct({
  projectId: Schema.NullOr(ProjectId),
  clientId: Schema.NullOr(ClientId),
});

type TargetColumns = typeof TargetColumns.Encoded;

export const hourlyRateRepositoryPgLayer = Layer.effect(
  HourlyRateRepository,
  Effect.gen(function* () {
    const database = yield* Database;
    const workspaceActor = yield* WorkspaceActor;

    const targetIs = ({ projectId, clientId }: TargetColumns) =>
      and(
        eq(hourlyRatesTable.workspaceId, workspaceActor.workspaceId),
        projectId === null
          ? isNull(hourlyRatesTable.projectId)
          : eq(hourlyRatesTable.projectId, projectId),
        clientId === null
          ? isNull(hourlyRatesTable.clientId)
          : eq(hourlyRatesTable.clientId, clientId)
      );

    const upsertHourlyRate = SqlSchema.findOne({
      Request: HourlyRateRow,
      Result: HourlyRateRow,
      execute: (row) =>
        database.drizzle
          .insert(hourlyRatesTable)
          .values({ ...row, workspaceId: workspaceActor.workspaceId })
          .onConflictDoUpdate({
            target: [
              hourlyRatesTable.workspaceId,
              hourlyRatesTable.projectId,
              hourlyRatesTable.clientId,
            ],
            set: { amount: row.amount },
          })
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
      upsert: Effect.fn("HourlyRateRepository.upsert")(function* (hourlyRate) {
        return yield* upsertHourlyRate(hourlyRate).pipe(Effect.orDie);
      }),
      delete: Effect.fn("HourlyRateRepository.delete")(function* (target) {
        return yield* deleteHourlyRate(hourlyRateTargetColumns(target)).pipe(
          Effect.orDie
        );
      }),
    });
  })
);
