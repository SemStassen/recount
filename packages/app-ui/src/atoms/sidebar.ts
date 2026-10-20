import { Schema } from "effect";
import { Atom } from "effect/reactivity";

import { localStorageAtomRuntime } from "#runtime/local-storage.ts";

export const sidebarOpenAtom = Atom.kvs({
  runtime: localStorageAtomRuntime,
  key: "recount.sidebar-open",
  schema: Schema.Boolean,
  defaultValue: () => true,
  mode: "sync",
}).pipe(Atom.keepAlive);
