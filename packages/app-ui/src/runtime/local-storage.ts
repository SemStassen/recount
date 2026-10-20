import { KeyValueStore } from "effect/persistence";
import { Atom } from "effect/reactivity";

/** Runs atoms that persist to the browser's localStorage, such as `Atom.kvs`. */
export const localStorageAtomRuntime = Atom.runtime(
  KeyValueStore.layerStorage(() => localStorage)
);
