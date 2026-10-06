import { Schema } from "effect";
import { Rpc, RpcGroup } from "effect/unstable/rpc";

import {
  recordedActivityEvidenceContract,
  recordedActivityContracts,
} from "../recorded-activity-contracts.ts";

export const recorderDescriptorFilename = "recorder.json";

/** Discovery contract written by the recorder and read anew for each call. */
export const RecorderDescriptor = Schema.Struct({
  version: Schema.Literal(1),
  host: Schema.Literal("127.0.0.1"),
  port: Schema.Number,
  token: Schema.String,
});

export type RecorderDescriptor = typeof RecorderDescriptor.Type;

/** Local connection failures, not expected failures carried by RecorderRpc. */
export class RecorderTransportError extends Schema.TaggedError<RecorderTransportError>()(
  "desktop/RecorderTransportError",
  { cause: Schema.Unknown }
) {}

/** Application main process and other native clients → recorder contracts carried by local HTTP. */
export class RecorderRpc extends RpcGroup.make(
  Rpc.make("getRecordedActivityEvidence", recordedActivityEvidenceContract),
  Rpc.make("getCaptureStatus", recordedActivityContracts.getCaptureStatus),
  Rpc.make("setCaptureEnabled", recordedActivityContracts.setCaptureEnabled),
  Rpc.make("retryCapture", recordedActivityContracts.retryCapture),
  Rpc.make(
    "getRecordedActivitySummary",
    recordedActivityContracts.getRecordedActivitySummary
  )
) {}
