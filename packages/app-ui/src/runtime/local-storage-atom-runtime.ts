import { KeyValueStore } from "effect/persistence";

import { appAtomRuntime } from "./atom-runtime.ts";

export const localStorageAtomRuntime = appAtomRuntime(
  KeyValueStore.layerStorage(() => localStorage)
);
