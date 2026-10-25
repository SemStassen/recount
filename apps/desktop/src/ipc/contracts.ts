import {
  ActiveWorkspace,
  DailyReviewError,
  DailyReviewSettings,
  ReviewSession,
  RecordedActivityFailedError,
  RecordedActivityHistoryUnavailableError,
  RecordedActivityStatus,
  RecordedActivitySummary,
  RecordedActivitySummaryQuery,
  WorkSuggestionDay,
  WorkSuggestionDayKey,
  WorkSuggestionRequest,
  WorkSuggestionProgress,
  WorkSuggestionReview,
  WorkSuggestionError,
} from "@recount/app-ui/host";
import { Schema } from "effect";

import { defineIpcContract } from "./define-ipc-contract.ts";
import type { BridgeOf, OperationsOf } from "./define-ipc-contract.ts";

/** Electron-free declarations for everything exposed by preload. */
export const desktopIpc = {
  recordedActivity: {
    getRecordedActivitySummary: defineIpcContract(
      "recordedActivity:getRecordedActivitySummary",
      {
        payload: Schema.Struct({ query: RecordedActivitySummaryQuery }),
        success: RecordedActivitySummary,
        error: Schema.Union([
          RecordedActivityFailedError,
          RecordedActivityHistoryUnavailableError,
        ]),
      }
    ),
    getCaptureStatus: defineIpcContract("recordedActivity:getCaptureStatus", {
      payload: Schema.Void,
      success: RecordedActivityStatus,
      error: RecordedActivityFailedError,
    }),
    retryCapture: defineIpcContract("recordedActivity:retryCapture", {
      payload: Schema.Void,
      success: RecordedActivityStatus,
      error: RecordedActivityFailedError,
    }),
    setCaptureEnabled: defineIpcContract("recordedActivity:setCaptureEnabled", {
      payload: Schema.Struct({ enabled: Schema.Boolean }),
      success: RecordedActivityStatus,
      error: RecordedActivityFailedError,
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
      error: WorkSuggestionError,
    }),
    getDay: defineIpcContract("workSuggestions:getDay", {
      payload: WorkSuggestionDayKey,
      success: WorkSuggestionDay,
      error: WorkSuggestionError,
    }),
    review: defineIpcContract("workSuggestions:review", {
      payload: Schema.Struct({
        key: WorkSuggestionDayKey,
        review: WorkSuggestionReview,
      }),
      success: WorkSuggestionDay,
      error: WorkSuggestionError,
    }),
  },
  dailyReview: {
    getSettings: defineIpcContract("dailyReview:getSettings", {
      payload: Schema.Void,
      success: DailyReviewSettings,
      error: DailyReviewError,
    }),
    setSettings: defineIpcContract("dailyReview:setSettings", {
      payload: DailyReviewSettings,
      success: Schema.Void,
      error: DailyReviewError,
    }),
    setActiveWorkspace: defineIpcContract("dailyReview:setActiveWorkspace", {
      payload: ActiveWorkspace,
      success: Schema.Void,
      error: DailyReviewError,
    }),
    listSessions: defineIpcContract("dailyReview:listSessions", {
      payload: Schema.Void,
      success: Schema.Array(ReviewSession),
      error: DailyReviewError,
    }),
    takeRequestedDay: defineIpcContract("dailyReview:takeRequestedDay", {
      payload: Schema.Void,
      success: Schema.NullOr(WorkSuggestionDayKey),
      error: DailyReviewError,
    }),
  },
};

/** Main-to-renderer nudges without payloads; the renderer reads the details through requests. */
export const desktopSignals = {
  dayRequested: "dailyReview:dayRequested",
  dayChanged: "workSuggestions:dayChanged",
} as const;

export type DesktopSignal =
  (typeof desktopSignals)[keyof typeof desktopSignals];

export type DesktopBridge = BridgeOf<typeof desktopIpc> & {
  readonly signals: {
    /** Returns an unsubscribe. */
    readonly subscribe: (
      signal: DesktopSignal,
      listener: () => void
    ) => () => void;
  };
};

export type DesktopIpcOperation = OperationsOf<typeof desktopIpc>;
