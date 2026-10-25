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
    listForDay: async (payload) =>
      await invokeIpc(desktopIpc.workSuggestions.listForDay, payload),
    recordDecision: async (payload) =>
      await invokeIpc(desktopIpc.workSuggestions.recordDecision, payload),
    getSettings: async () =>
      await invokeIpc(desktopIpc.workSuggestions.getSettings),
    setSettings: async (payload) =>
      await invokeIpc(desktopIpc.workSuggestions.setSettings, payload),
    setActiveWorkspace: async (payload) =>
      await invokeIpc(desktopIpc.workSuggestions.setActiveWorkspace, payload),
    takeDayToOpen: async () =>
      await invokeIpc(desktopIpc.workSuggestions.takeDayToOpen),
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
