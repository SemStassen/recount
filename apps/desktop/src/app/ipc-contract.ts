import type { screenObservationIpc } from "./screen-observation/ipc-contract.ts";

type Operations = typeof screenObservationIpc;

type ScreenObservationBridge = {
  readonly [Name in keyof Operations]: (
    ...args: Operations[Name]["payload"]["Encoded"]
  ) => Promise<Operations[Name]["reply"]["Encoded"]>;
};

/** Channel signatures are inferred from the operation schemas. */
export type RequestResponseChannels = {
  readonly [Name in keyof Operations as `screenObservation:${Name}`]: ScreenObservationBridge[Name];
};

export interface DesktopPreloadApi {
  readonly screenObservation: ScreenObservationBridge;
}

declare global {
  interface Window {
    readonly recount?: DesktopPreloadApi;
  }
}
