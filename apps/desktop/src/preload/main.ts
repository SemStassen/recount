import { contextBridge } from "electron";

import type { DesktopBridge } from "../ipc/contracts.ts";
import { desktopIpc } from "../ipc/contracts.ts";
import { invokeIpc } from "./invoke-ipc.ts";

const bridge: DesktopBridge = {
  workSuggestions: {
    generate: async (payload) =>
      await invokeIpc(desktopIpc.workSuggestions.generate, payload),
    progress: async (payload) =>
      await invokeIpc(desktopIpc.workSuggestions.progress, payload),
    cancel: async (payload) =>
      await invokeIpc(desktopIpc.workSuggestions.cancel, payload),
  },
  recordedActivity: {
    getRecordedActivitySummary: async (payload) =>
      await invokeIpc(
        desktopIpc.recordedActivity.getRecordedActivitySummary,
        payload
      ),
    getCaptureStatus: async () =>
      await invokeIpc(desktopIpc.recordedActivity.getCaptureStatus),
    retryCapture: async () =>
      await invokeIpc(desktopIpc.recordedActivity.retryCapture),
    setCaptureEnabled: async (payload) =>
      await invokeIpc(desktopIpc.recordedActivity.setCaptureEnabled, payload),
  },
};

contextBridge.exposeInMainWorld("recount", bridge);
