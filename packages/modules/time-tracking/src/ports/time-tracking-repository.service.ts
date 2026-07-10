import type { RepositoryError, TrackedTimeId } from "@recount/core";
import type { Effect, Option } from "effect";
import { Context } from "effect";

import type { Timer } from "../domain/timer.entity";

type TimerEntity = typeof Timer.entity.Type;

export interface TimeTrackingRepositoryService {
  readonly readTimer: Effect.Effect<
    Option.Option<TimerEntity>,
    RepositoryError
  >;
  readonly readTimerById: (
    id: TrackedTimeId
  ) => Effect.Effect<Option.Option<TimerEntity>, RepositoryError>;
}

export class TimeTrackingRepository extends Context.Service<
  TimeTrackingRepository,
  TimeTrackingRepositoryService
>()("@recount/time-tracking/TimeTrackingRepository") {}
