import {
  RecordedActivityFailedError,
  RecordedActivityHistoryUnavailableError,
  RecordedActivityStatus,
  RecordedActivitySummary,
  RecordedActivitySummaryQuery,
  WorkSuggestionRequest,
  WorkSuggestionResult,
  WorkSuggestionProgress,
  WorkSuggestionError,
} from "@recount/app-ui/host";
import { Schema } from "effect";

import { defineIpcContract } from "./ipc-contract.ts";
import type { BridgeOf, OperationsOf } from "./ipc-contract.ts";

/** Electron-free declarations for everything exposed by preload. */
export const applicationIpc = {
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
      success: WorkSuggestionResult,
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
  },
};

export type ApplicationBridge = BridgeOf<typeof applicationIpc>;

export type ApplicationIpcOperation = OperationsOf<typeof applicationIpc>;
