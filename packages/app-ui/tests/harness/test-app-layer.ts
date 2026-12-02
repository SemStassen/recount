import { Layer } from "effect";
import { Reactivity } from "effect/reactivity";
import type { Atom } from "effect/reactivity";

import { CommandClient } from "../../src/command/command-client.ts";
import { Analytics } from "../../src/runtime/analytics.ts";
import { AtomRpcClient } from "../../src/runtime/atom-rpc-client.ts";
import { BetterAuthClient } from "../../src/runtime/better-auth-client.ts";
import type { appAtomRuntime } from "../../src/runtime/runtime.ts";
import { Toaster } from "../../src/runtime/ui-services.ts";

type AppLayer = Atom.Type<typeof appAtomRuntime.layer>;

// Typed as the app layer, so a service that the app layer gains does not compile until it is here.
const unusedAppLayer: AppLayer = Layer.mergeAll(
  Layer.mock(AtomRpcClient)({}),
  Layer.mock(CommandClient)({}),
  Layer.mock(BetterAuthClient)({}),
  Layer.mock(Toaster)({}),
  Layer.mock(Analytics)({}),
  Reactivity.layer
);

/**
 * The app layer of a test: `fakes` for the services under test, and for every other app service
 * one that dies when the code under test calls it. Give it to the atoms of a test registry with
 * `Atom.initialValue(appAtomRuntime.layer, testAppLayer(fakes))`.
 */
export const testAppLayer = <Service extends Layer.Success<AppLayer>>(
  fakes: Layer.Layer<Service>
): AppLayer => Layer.merge(unusedAppLayer, fakes);
