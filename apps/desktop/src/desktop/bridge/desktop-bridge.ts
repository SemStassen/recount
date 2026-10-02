import type { Schema } from "effect";

import type {
  screenObservationChannels,
  screenObservationIpc,
} from "./screen-observation-ipc.ts";

type Operations = typeof screenObservationIpc;

type Payload<Name extends keyof Operations> =
  Operations[Name]["payload"]["Encoded"];

type ScreenObservationBridge = {
  readonly [Name in keyof Operations]: (
    ...args: [Payload<Name>] extends [Schema.Void["Encoded"]]
      ? []
      : [payload: Payload<Name>]
  ) => Promise<Operations[Name]["reply"]["Encoded"]>;
};

/** Channel signatures are inferred from the operation schemas. */
export type IpcInvokeChannels = {
  readonly [Name in keyof Operations as (typeof screenObservationChannels)[Name]]: ScreenObservationBridge[Name];
};

export interface DesktopBridge {
  readonly screenObservation: ScreenObservationBridge;
}
