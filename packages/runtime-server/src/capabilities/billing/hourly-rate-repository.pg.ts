import { Database, hourlyRatesTable } from "@recount/db";
import { HourlyRateRepository } from "@recount/domain/billing/ports";
import { WorkspaceActor } from "@recount/kernel";
import { and, eq, isNull } from "drizzle-orm";
import { Effect, Layer } from "effect";
import { SqlSchema } from "effect/sql";

import {
  HourlyRateRow,
  HourlyRateKeyColumns,
  hourlyRateTargetColumns,
} from "./hourly-rate-row.ts";

export const hourlyRateRepositoryPgLayer = Layer.effect(
  HourlyRateRepository,
  Effect.gen(function* () {
    const database = yield* Database;
    const workspaceActor = yield* WorkspaceActor;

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
              hourlyRatesTable.effectiveFrom,
            ],
            set: row,
          })
          .returning()
          .execute(),
    });

    const deleteHourlyRate = SqlSchema.void({
      Request: HourlyRateKeyColumns,
      execute: ({ projectId, clientId, effectiveFrom }) =>
        database.drizzle
          .delete(hourlyRatesTable)
          .where(
            and(
              eq(hourlyRatesTable.workspaceId, workspaceActor.workspaceId),
              projectId === null
                ? isNull(hourlyRatesTable.projectId)
                : eq(hourlyRatesTable.projectId, projectId),
              clientId === null
                ? isNull(hourlyRatesTable.clientId)
                : eq(hourlyRatesTable.clientId, clientId),
              effectiveFrom === null
                ? isNull(hourlyRatesTable.effectiveFrom)
                : eq(hourlyRatesTable.effectiveFrom, effectiveFrom)
            )
          )
          .execute(),
    });

    return HourlyRateRepository.of({
      upsert: Effect.fn("HourlyRateRepository.upsert")(function* (hourlyRate) {
        return yield* upsertHourlyRate(hourlyRate).pipe(Effect.orDie);
      }),
      delete: Effect.fn("HourlyRateRepository.delete")(
        function* (target, effectiveFrom) {
          return yield* deleteHourlyRate({
            ...hourlyRateTargetColumns(target),
            effectiveFrom,
          }).pipe(Effect.orDie);
        }
      ),
    });
  })
);
