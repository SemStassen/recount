import type { RepositoryError } from "@recount/core";
import { Context } from "effect";
import type { Effect, Option } from "effect";

import type { TimeRecord } from "./time-record/time-record";
import type { Timer } from "./time-record/timer";
import type { TimeRecordNotFoundError } from "./time-tracking-errors";

interface TimeTrackingRepositoryShape {
  readonly delete: (params: {
    readonly scope: TimeRecord.Scope;
    readonly timeRecord: TimeRecord.Type;
  }) => Effect.Effect<
    TimeRecord.Type,
    TimeRecordNotFoundError | RepositoryError
  >;
  readonly findTimer: (params: {
    readonly scope: TimeRecord.Scope;
  }) => Effect.Effect<Option.Option<Timer.Type>, RepositoryError>;
  readonly get: (params: {
    readonly scope: TimeRecord.Scope;
    readonly timeRecordId: TimeRecord.Type["id"];
  }) => Effect.Effect<
    TimeRecord.Type,
    TimeRecordNotFoundError | RepositoryError
  >;
  readonly insert: (params: {
    readonly scope: TimeRecord.Scope;
    readonly timeRecord: TimeRecord.Type;
  }) => Effect.Effect<TimeRecord.Type, RepositoryError>;
  readonly update: (params: {
    readonly scope: TimeRecord.Scope;
    readonly timeRecord: TimeRecord.Type;
  }) => Effect.Effect<
    TimeRecord.Type,
    TimeRecordNotFoundError | RepositoryError
  >;
}

export class TimeTrackingRepository extends Context.Service<
  TimeTrackingRepository,
  TimeTrackingRepositoryShape
>()("@recount/time-tracking/TimeTrackingRepository") {}
