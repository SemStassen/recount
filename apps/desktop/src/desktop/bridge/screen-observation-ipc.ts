import { Schema } from "effect";

import { screenObservationContracts } from "../../shared/contracts.ts";
import { defineIpcOperation } from "./define-ipc-operation.ts";

/** Electron IPC adds argument tuples and reply codecs to the shared contracts. */
export const screenObservationIpc = {
  getActivitySummary: defineIpcOperation({
    ...screenObservationContracts.getActivitySummary,
    payload: Schema.Tuple([
      screenObservationContracts.getActivitySummary.payload,
    ]),
  }),
  getCaptureStatus: defineIpcOperation({
    ...screenObservationContracts.getCaptureStatus,
    payload: Schema.Tuple([]),
  }),
  retryScreenpipeStartup: defineIpcOperation({
    ...screenObservationContracts.retryScreenpipeStartup,
    payload: Schema.Tuple([]),
  }),
  setCapturePreference: defineIpcOperation({
    ...screenObservationContracts.setCapturePreference,
    payload: Schema.Tuple([
      screenObservationContracts.setCapturePreference.payload,
    ]),
  }),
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
