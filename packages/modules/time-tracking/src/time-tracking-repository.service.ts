import type { RepositoryError } from "@recount/kernel";
import { Context } from "effect";
import type { Effect, Option } from "effect";

import type { TimeRecord, TimeRecordScope } from "./time-record/time-record";
import type { Timer } from "./time-record/timer";
import type { TimeRecordNotFoundError } from "./time-tracking-errors";

interface TimeTrackingRepositoryShape {
  readonly delete: (params: {
    readonly scope: TimeRecordScope;
    readonly timeRecord: TimeRecord;
  }) => Effect.Effect<
    TimeRecord,
    TimeRecordNotFoundError | RepositoryError.Unexpected
  >;
  readonly findTimer: (params: {
    readonly scope: TimeRecordScope;
  }) => Effect.Effect<Option.Option<Timer>, RepositoryError.Unexpected>;
  readonly findById: (params: {
    readonly scope: TimeRecordScope;
    readonly timeRecordId: TimeRecord["id"];
  }) => Effect.Effect<Option.Option<TimeRecord>, RepositoryError.Unexpected>;
  readonly insert: (params: {
    readonly scope: TimeRecordScope;
    readonly timeRecord: TimeRecord;
  }) => Effect.Effect<TimeRecord, RepositoryError.Unexpected>;
  readonly update: (params: {
    readonly scope: TimeRecordScope;
    readonly timeRecord: TimeRecord;
  }) => Effect.Effect<
    TimeRecord,
    TimeRecordNotFoundError | RepositoryError.Unexpected
  >;
}

export class TimeTrackingRepository extends Context.Service<
  TimeTrackingRepository,
  TimeTrackingRepositoryShape
>()("@recount/time-tracking/TimeTrackingRepository") {}
