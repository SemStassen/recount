import { Schema } from "effect";

import type {
  CreateTimeEntryCommandType,
  StartTimerCommandType,
  StopTimerCommandType,
  TimeTrackingCommandType,
} from "./time-tracking";
import { CommandId, TrackedTimeId } from "./time-tracking/core";

export type DemoCommand = TimeTrackingCommandType;

const randomHex = (length: number): string => {
  const bytes = crypto.getRandomValues(new Uint8Array(Math.ceil(length / 2)));
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0"))
    .join("")
    .slice(0, length);
};

const makeUuidV7 = (): string => {
  const timestamp = Date.now().toString(16).padStart(12, "0").slice(-12);
  const variant = (8 + Math.floor(Math.random() * 4)).toString(16);

  return `${timestamp.slice(0, 8)}-${timestamp.slice(8, 12)}-7${randomHex(3)}-${variant}${randomHex(3)}-${randomHex(12)}`;
};

export const makeCommandId = (): StartTimerCommandType["commandId"] =>
  Schema.decodeUnknownSync(CommandId)(makeUuidV7());

export const makeTrackedTimeId = (): StartTimerCommandType["timerId"] =>
  Schema.decodeUnknownSync(TrackedTimeId)(makeUuidV7());

export const command = {
  startTimer: ({
    startedAt = new Date(),
  }: { readonly startedAt?: Date } = {}): StartTimerCommandType => ({
    type: "timer.start",
    commandId: makeCommandId(),
    timerId: makeTrackedTimeId(),
    startedAt,
  }),
  stopTimer: (params: {
    readonly timerId: StopTimerCommandType["timerId"];
    readonly stoppedAt?: Date;
  }): StopTimerCommandType => ({
    type: "timer.stop",
    commandId: makeCommandId(),
    timerId: params.timerId,
    stoppedAt: params.stoppedAt ?? new Date(),
  }),
  createTimeEntry: (params: {
    readonly startedAt: Date;
    readonly stoppedAt: Date;
  }): CreateTimeEntryCommandType => ({
    type: "timeEntry.create",
    commandId: makeCommandId(),
    timeEntryId: makeTrackedTimeId(),
    startedAt: params.startedAt,
    stoppedAt: params.stoppedAt,
  }),
} as const;

export const serializeStore = (store: {
  readonly timer: unknown;
  readonly timeEntries: ReadonlyArray<unknown>;
  readonly pendingCommands?: ReadonlyArray<unknown>;
}) => ({
  timer: store.timer,
  timeEntries: store.timeEntries,
  pendingCommands: store.pendingCommands ?? [],
});
