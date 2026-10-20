import { Schema } from "effect";
import { KeyValueStore } from "effect/persistence";
import { Atom } from "effect/reactivity";

const localStorageRuntime = Atom.runtime(
  KeyValueStore.layerStorage(() => localStorage)
);

export const sidebarOpenAtom = Atom.kvs({
  runtime: localStorageRuntime,
  key: "recount.sidebar-open",
  schema: Schema.Boolean,
  defaultValue: () => true,
  mode: "sync",
}).pipe(Atom.keepAlive);
