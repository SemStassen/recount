import { screenObservationContracts } from "../../shared/contracts.ts";
import { defineIpcOperation } from "./define-ipc-operation.ts";

/** Electron IPC uses the shared request contracts and adds reply codecs. */
export const screenObservationIpc = {
  getActivitySummary: defineIpcOperation(
    screenObservationContracts.getActivitySummary
  ),
  getCaptureStatus: defineIpcOperation(
    screenObservationContracts.getCaptureStatus
  ),
  retryScreenpipeStartup: defineIpcOperation(
    screenObservationContracts.retryScreenpipeStartup
  ),
  setCapturePreference: defineIpcOperation(
    screenObservationContracts.setCapturePreference
  ),
};

/** Preload and main-process handlers share these wire names. */
export const screenObservationChannels = {
  getActivitySummary: "screenObservation:getActivitySummary",
  getCaptureStatus: "screenObservation:getCaptureStatus",
  retryScreenpipeStartup: "screenObservation:retryScreenpipeStartup",
  setCapturePreference: "screenObservation:setCapturePreference",
} as const satisfies {
  readonly [Name in keyof typeof screenObservationIpc]: `screenObservation:${Name}`;
};
