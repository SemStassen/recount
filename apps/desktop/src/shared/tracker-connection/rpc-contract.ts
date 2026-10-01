import { ScreenObservationFailedError } from "@recount/interface/platform";
import { Schema } from "effect";
import { Rpc, RpcGroup } from "effect/unstable/rpc";

import { screenObservationContracts } from "../contracts.ts";

/** Desktop main process and other native clients → tracker contracts carried by local HTTP. */
export class TrackerRpc extends RpcGroup.make(
  Rpc.make("getStatus", screenObservationContracts.getStatus),
  Rpc.make(
    "setCapturePreference",
    screenObservationContracts.setCapturePreference
  ),
  Rpc.make("retryCapture", screenObservationContracts.retryCapture),
  Rpc.make("getActivitySummary", screenObservationContracts.getActivitySummary),
  Rpc.make("shutdown", {
    success: Schema.Void,
    error: ScreenObservationFailedError,
  })
) {}
