import type { RepositoryError } from "@recount/kernel";
import type { ProjectNotFoundError } from "@recount/project";
import { Context } from "effect";
import type { Effect, Option } from "effect";

import type { TimeRecord, TimeRecordScope } from "./time-record/time-record.ts";
import type { Timer } from "./time-record/timer.ts";
import type { TimeRecordNotFoundError } from "./time-tracking-errors.ts";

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
  }) => Effect.Effect<
    TimeRecord,
    ProjectNotFoundError | RepositoryError.Unexpected
  >;
  readonly update: (params: {
    readonly scope: TimeRecordScope;
    readonly timeRecord: TimeRecord;
  }) => Effect.Effect<
    TimeRecord,
    ProjectNotFoundError | TimeRecordNotFoundError | RepositoryError.Unexpected
  >;
}

export class TimeTrackingRepository extends Context.Service<
  TimeTrackingRepository,
  TimeTrackingRepositoryShape
>()("@recount/time-tracking/TimeTrackingRepository") {}
