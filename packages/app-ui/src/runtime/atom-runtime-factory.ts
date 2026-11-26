import { Layer } from "effect";
import { Atom } from "effect/reactivity";

/**
 * Builds every atom runtime in the memo map of the app runtime. Thus they share one instance of
 * each service, such as the Reactivity that refreshes queries after a write.
 */
export const atomRuntimeFactory = Atom.context({
  memoMap: Layer.makeMemoMapUnsafe(),
});
