import { Layer } from "effect";
import { Atom } from "effect/reactivity";

/**
 * The app runtime and every atom runtime build their Layers in this memo map. Thus they share one
 * instance of each service, such as the Reactivity that refreshes queries after a write.
 */
export const appMemoMap = Layer.makeMemoMapUnsafe();

export const appAtomRuntime = Atom.context({ memoMap: appMemoMap });
