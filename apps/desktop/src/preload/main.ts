import { contextBridge } from "electron";

import type { ApplicationBridge } from "../bridge/application-bridge.ts";
import { applicationIpc } from "../bridge/application-bridge.ts";
import { invokeIpc } from "./invoke-ipc.ts";

const bridge: ApplicationBridge = {
  workSuggestions: {
    generate: async (payload) =>
      await invokeIpc(applicationIpc.workSuggestions.generate, payload),
    progress: async (payload) =>
      await invokeIpc(applicationIpc.workSuggestions.progress, payload),
    cancel: async (payload) =>
      await invokeIpc(applicationIpc.workSuggestions.cancel, payload),
  },
  recordedActivity: {
    getRecordedActivitySummary: async (payload) =>
      await invokeIpc(
        applicationIpc.recordedActivity.getRecordedActivitySummary,
        payload
      ),
    getCaptureStatus: async () =>
      await invokeIpc(applicationIpc.recordedActivity.getCaptureStatus),
    retryCapture: async () =>
      await invokeIpc(applicationIpc.recordedActivity.retryCapture),
    setCaptureEnabled: async (payload) =>
      await invokeIpc(
        applicationIpc.recordedActivity.setCaptureEnabled,
        payload
      ),
  },
};

contextBridge.exposeInMainWorld("recount", bridge);
