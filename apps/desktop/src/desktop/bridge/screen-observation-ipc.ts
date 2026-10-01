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
  getStatus: defineIpcOperation({
    ...screenObservationContracts.getStatus,
    payload: Schema.Tuple([]),
  }),
  retryCapture: defineIpcOperation({
    ...screenObservationContracts.retryCapture,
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
  getStatus: "screenObservation:getStatus",
  retryCapture: "screenObservation:retryCapture",
  setCapturePreference: "screenObservation:setCapturePreference",
} as const satisfies {
  readonly [Name in keyof typeof screenObservationIpc]: `screenObservation:${Name}`;
};
