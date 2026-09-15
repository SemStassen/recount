import { createContext, useContext } from "react";
import type { ReactNode } from "react";

import type { ScreenObservationHost } from "./screen-observation.ts";

/** Browser-safe capabilities supplied by the application host. */
export interface InterfaceHost {
  readonly screenObservation: ScreenObservationHost;
}

const InterfaceHostContext = createContext<InterfaceHost | null>(null);

export function InterfaceHostProvider({
  host,
  children,
}: {
  readonly host: InterfaceHost;
  readonly children: ReactNode;
}) {
  return <InterfaceHostContext value={host}>{children}</InterfaceHostContext>;
}

export const useInterfaceHost = (): InterfaceHost => {
  const host = useContext(InterfaceHostContext);

  if (host === null) {
    throw new Error("The interface host has not been provided.");
  }

  return host;
};
