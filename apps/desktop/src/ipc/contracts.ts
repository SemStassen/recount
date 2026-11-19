import {
  ActiveWorkspace,
  DailyReviewSettings,
  RecordedActivityStatus,
  RecordedActivitySummary,
  RecordedActivitySummaryQuery,
  WorkSuggestionDay,
  WorkSuggestionDayRange,
  WorkSuggestionRequest,
  WorkSuggestionProgress,
  WorkSuggestionDecision,
  WorkSuggestionError,
} from "@recount/app-ui/host";
import { Schema } from "effect";

import { defineIpcContract } from "./define-ipc-contract.ts";
import type { ChannelsOf } from "./define-ipc-contract.ts";

export const desktopIpc = {
  recordedActivity: {
    getRecordedActivitySummary: defineIpcContract(
      "recordedActivity:getRecordedActivitySummary",
      {
        payload: Schema.Struct({ query: RecordedActivitySummaryQuery }),
        success: RecordedActivitySummary,
        error: Schema.Never,
      }
    ),
    getCaptureStatus: defineIpcContract("recordedActivity:getCaptureStatus", {
      payload: Schema.Void,
      success: RecordedActivityStatus,
      error: Schema.Never,
    }),
    retryCapture: defineIpcContract("recordedActivity:retryCapture", {
      payload: Schema.Void,
      success: RecordedActivityStatus,
      error: Schema.Never,
    }),
    setCaptureEnabled: defineIpcContract("recordedActivity:setCaptureEnabled", {
      payload: Schema.Struct({ enabled: Schema.Boolean }),
      success: RecordedActivityStatus,
      error: Schema.Never,
    }),
  },
  workSuggestions: {
    generate: defineIpcContract("workSuggestions:generate", {
      payload: WorkSuggestionRequest,
      success: WorkSuggestionDay,
      error: WorkSuggestionError,
    }),
    progress: defineIpcContract("workSuggestions:progress", {
      payload: Schema.Struct({ runId: Schema.String }),
      success: WorkSuggestionProgress,
      error: WorkSuggestionError,
    }),
    cancel: defineIpcContract("workSuggestions:cancel", {
      payload: Schema.Struct({ runId: Schema.String }),
      success: Schema.Void,
      error: Schema.Never,
    }),
    listForDay: defineIpcContract("workSuggestions:listForDay", {
      payload: WorkSuggestionDayRange,
      success: WorkSuggestionDay,
      error: Schema.Never,
    }),
    recordDecision: defineIpcContract("workSuggestions:recordDecision", {
      payload: Schema.Struct({
        dayRange: WorkSuggestionDayRange,
        decision: WorkSuggestionDecision,
      }),
      success: WorkSuggestionDay,
      error: Schema.Never,
    }),
  },
  dailyReview: {
    getSettings: defineIpcContract("dailyReview:getSettings", {
      payload: Schema.Void,
      success: DailyReviewSettings,
      error: Schema.Never,
    }),
    setSettings: defineIpcContract("dailyReview:setSettings", {
      payload: DailyReviewSettings,
      success: Schema.Void,
      error: Schema.Never,
    }),
    setActiveWorkspace: defineIpcContract("dailyReview:setActiveWorkspace", {
      payload: ActiveWorkspace,
      success: Schema.Void,
      error: Schema.Never,
    }),
    takeDayToOpen: defineIpcContract("dailyReview:takeDayToOpen", {
      payload: Schema.Void,
      success: Schema.NullOr(WorkSuggestionDayRange),
      error: Schema.Never,
    }),
  },
};

/**
 * Signals from the main process to the renderer. They carry no payload. The renderer reads the
 * details through requests.
 */
export const desktopSignals = {
  dayToOpen: "dailyReview:dayToOpen",
  dayChanged: "workSuggestions:dayChanged",
} as const;

export type DesktopSignal =
  (typeof desktopSignals)[keyof typeof desktopSignals];

export type DesktopIpcChannel = ChannelsOf<typeof desktopIpc>;

export const desktopIpcChannels: ReadonlySet<string> = new Set(
  Object.values(desktopIpc).flatMap((capability) =>
    Object.values<{ readonly channel: string }>(capability).map(
      ({ channel }) => channel
    )
  )
);

/**
 * What the preload exposes. It forwards JSON on the contract channels and never encodes or decodes:
 * the contract does that on each side of the wire.
 */
export interface DesktopBridge {
  readonly invoke: (
    channel: DesktopIpcChannel,
    ...args: ReadonlyArray<Schema.Json>
  ) => Promise<Schema.Json>;
  readonly signals: {
    readonly subscribe: (
      signal: DesktopSignal,
      listener: () => void
    ) => () => void;
  };
}
