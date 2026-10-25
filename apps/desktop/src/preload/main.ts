import { contextBridge, ipcRenderer } from "electron";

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
    getDay: async (payload) =>
      await invokeIpc(desktopIpc.workSuggestions.getDay, payload),
    review: async (payload) =>
      await invokeIpc(desktopIpc.workSuggestions.review, payload),
  },
  dailyReview: {
    getSettings: async () =>
      await invokeIpc(desktopIpc.dailyReview.getSettings),
    setSettings: async (payload) =>
      await invokeIpc(desktopIpc.dailyReview.setSettings, payload),
    setActiveWorkspace: async (payload) =>
      await invokeIpc(desktopIpc.dailyReview.setActiveWorkspace, payload),
    listSessions: async () =>
      await invokeIpc(desktopIpc.dailyReview.listSessions),
    takeRequestedDay: async () =>
      await invokeIpc(desktopIpc.dailyReview.takeRequestedDay),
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
  signals: {
    subscribe: (signal, listener) => {
      // Drop the event: renderers receive the nudge, never Electron objects.
      const handler = () => {
        listener();
      };

      ipcRenderer.on(signal, handler);

      return () => {
        ipcRenderer.removeListener(signal, handler);
      };
    },
  },
};

contextBridge.exposeInMainWorld("recount", bridge);
