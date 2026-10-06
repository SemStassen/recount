import {
  WorkSuggestionRequest,
  WorkSuggestionResult,
  WorkSuggestionProgress,
  WorkSuggestionError,
} from "@recount/interface/platform";
import { Schema } from "effect";

import { recordedActivityContracts } from "../../shared/recorded-activity-contracts.ts";
import { defineIpcContract } from "./ipc-contract.ts";
import type { BridgeOf, OperationsOf } from "./ipc-contract.ts";

/** Electron-free declarations for everything exposed by application preload. */
export const applicationIpc = {
  recordedActivity: {
    getRecordedActivitySummary: defineIpcContract(
      "recordedActivity:getRecordedActivitySummary",
      recordedActivityContracts.getRecordedActivitySummary
    ),
    getCaptureStatus: defineIpcContract(
      "recordedActivity:getCaptureStatus",
      recordedActivityContracts.getCaptureStatus
    ),
    retryCapture: defineIpcContract(
      "recordedActivity:retryCapture",
      recordedActivityContracts.retryCapture
    ),
    setCaptureEnabled: defineIpcContract(
      "recordedActivity:setCaptureEnabled",
      recordedActivityContracts.setCaptureEnabled
    ),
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
