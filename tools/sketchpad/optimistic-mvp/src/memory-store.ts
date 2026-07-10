import { Effect, Layer, Option, Schema } from "effect";
import { KeyValueStore } from "effect/unstable/persistence";

import type {
  TimeTrackingChangeset,
  TimeTrackingRepositoryService,
} from "./time-tracking";
import { TimeEntry, TimeTrackingRepository, Timer } from "./time-tracking";

type TimerEntity = typeof Timer.entity.Type;
type TimeEntryEntity = typeof TimeEntry.entity.Type;
type TrackedTimeId = Parameters<
  TimeTrackingRepositoryService["readTimerById"]
>[0];

const TIMER_KEY = "time-tracking:timer";
const TIME_ENTRIES_KEY = "time-tracking:time-entries";
const StoredTimer = Schema.NullOr(Timer.entity);
const StoredTimeEntries = Schema.Array(TimeEntry.entity);

export interface StoreSnapshot {
  readonly timer: TimerEntity | null;
  readonly timeEntries: ReadonlyArray<TimeEntryEntity>;
}

const cloneDate = (value: Date): Date => new Date(value);

const cloneTimer = (timer: TimerEntity | null): TimerEntity | null =>
  timer === null
    ? null
    : {
        ...timer,
        startedAt: cloneDate(timer.startedAt),
      };

const cloneEntry = (entry: TimeEntryEntity): TimeEntryEntity => ({
  ...entry,
  startedAt: cloneDate(entry.startedAt),
  stoppedAt: cloneDate(entry.stoppedAt),
});

const nullableToOption = <T>(value: T | null): Option.Option<T> =>
  value === null ? Option.none() : Option.some(value);

const dateReviver = (_key: string, value: unknown): unknown => {
  if (typeof value !== "string") {
    return value;
  }

  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : date;
};

const encode = (value: unknown): string => JSON.stringify(value);

const parseJson = (value: string): unknown => JSON.parse(value, dateReviver);

const decodeStoredTimer = (value: string): TimerEntity | null =>
  Schema.decodeUnknownSync(StoredTimer)(parseJson(value));

const decodeStoredTimeEntries = (
  value: string
): ReadonlyArray<TimeEntryEntity> =>
  Schema.decodeUnknownSync(StoredTimeEntries)(parseJson(value));

export const makeMemoryTrackedTimeStore =
  async (): Promise<MemoryTrackedTimeStore> =>
    await Effect.runPromise(
      Effect.gen(function* () {
        const keyValueStore = yield* KeyValueStore.KeyValueStore;

        return new MemoryTrackedTimeStore(keyValueStore);
      }).pipe(Effect.provide(KeyValueStore.layerMemory))
    );

export class MemoryTrackedTimeStore implements TimeTrackingRepositoryService {
  readonly #keyValueStore: KeyValueStore.KeyValueStore;

  readonly layer = Layer.succeed(TimeTrackingRepository)(this);

  constructor(keyValueStore: KeyValueStore.KeyValueStore) {
    this.#keyValueStore = keyValueStore;
  }

  readonly readTimer: TimeTrackingRepositoryService["readTimer"] = Effect.sync(
    () => nullableToOption(this.getTimer())
  );

  readonly readTimerById: TimeTrackingRepositoryService["readTimerById"] = (
    id
  ) => Effect.sync(() => nullableToOption(this.getTimerById(id)));

  get timer(): TimerEntity | null {
    return this.getTimer();
  }

  get timeEntries(): ReadonlyArray<TimeEntryEntity> {
    return this.getTimeEntries().map(cloneEntry);
  }

  getTimer(): TimerEntity | null {
    return cloneTimer(this.readStoredTimer());
  }

  getTimerById(id: TrackedTimeId): TimerEntity | null {
    const currentTimer = this.getTimer();
    const timer = currentTimer?.id === id ? currentTimer : null;
    return cloneTimer(timer);
  }

  getTimeEntries(): ReadonlyArray<TimeEntryEntity> {
    return this.readStoredTimeEntries();
  }

  apply(changeset: TimeTrackingChangeset): void {
    let timer = this.getTimer();
    const timeEntries = [...this.getTimeEntries()];

    if (
      changeset.timer.deleted !== null &&
      timer?.id === changeset.timer.deleted
    ) {
      timer = null;
    }

    if (changeset.timer.created !== null) {
      timer = cloneTimer(changeset.timer.created);
    }

    for (const entry of changeset.timeEntries.created) {
      timeEntries.push(cloneEntry(entry));
    }

    for (const updatedEntry of changeset.timeEntries.updated) {
      const index = timeEntries.findIndex(
        (entry) => entry.id === updatedEntry.id
      );

      if (index !== -1) {
        timeEntries[index] = cloneEntry(updatedEntry);
      }
    }

    this.writeJson(TIMER_KEY, timer);
    this.writeJson(TIME_ENTRIES_KEY, timeEntries);
  }

  snapshot(): StoreSnapshot {
    return {
      timer: this.timer,
      timeEntries: this.timeEntries,
    };
  }

  restore(snapshot: StoreSnapshot): void {
    this.writeJson(TIMER_KEY, cloneTimer(snapshot.timer));
    this.writeJson(TIME_ENTRIES_KEY, snapshot.timeEntries.map(cloneEntry));
  }

  clear(): void {
    Effect.runSync(this.#keyValueStore.clear);
  }

  private readStoredTimer(): TimerEntity | null {
    const value = Effect.runSync(this.#keyValueStore.get(TIMER_KEY));

    return value === undefined ? null : decodeStoredTimer(value);
  }

  private readStoredTimeEntries(): ReadonlyArray<TimeEntryEntity> {
    const value = Effect.runSync(this.#keyValueStore.get(TIME_ENTRIES_KEY));

    return value === undefined ? [] : decodeStoredTimeEntries(value);
  }

  private writeJson(key: string, value: unknown): void {
    Effect.runSync(this.#keyValueStore.set(key, encode(value)));
  }
}
