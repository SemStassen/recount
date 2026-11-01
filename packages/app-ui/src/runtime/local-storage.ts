import { KeyValueStore } from "effect/persistence";

import { appAtomRuntime } from "./atom-runtime.ts";

/** Runs atoms that persist to the browser's localStorage, such as `Atom.kvs`. */
export const localStorageAtomRuntime = appAtomRuntime(
  KeyValueStore.layerStorage(() => localStorage)
);
