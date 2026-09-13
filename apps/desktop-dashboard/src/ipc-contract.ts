import { screenObservationIpc } from "./screen-observation/ipc-contract.ts";
import type { ScreenObservationPreloadApi } from "./screen-observation/ipc-contract.ts";

export const desktopIpc = {
  screenObservation: screenObservationIpc,
} as const;

export interface DesktopPreloadApi {
  readonly screenObservation: ScreenObservationPreloadApi;
}

declare global {
  interface Window {
    readonly recount?: DesktopPreloadApi;
  }
}
