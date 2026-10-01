import type {
  screenObservationChannels,
  screenObservationIpc,
} from "./screen-observation-ipc.ts";

type Operations = typeof screenObservationIpc;

type ScreenObservationBridge = {
  readonly [Name in keyof Operations]: (
    ...args: Operations[Name]["payload"]["Encoded"]
  ) => Promise<Operations[Name]["reply"]["Encoded"]>;
};

/** Channel signatures are inferred from the operation schemas. */
export type IpcInvokeChannels = {
  readonly [Name in keyof Operations as (typeof screenObservationChannels)[Name]]: ScreenObservationBridge[Name];
};

export interface DesktopBridge {
  readonly screenObservation: ScreenObservationBridge;
}
