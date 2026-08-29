import { scheduleTask } from "@effect/atom-react";
import * as AtomRegistry from "effect/unstable/reactivity/AtomRegistry";

export const appAtomRegistry = AtomRegistry.make({
  scheduleTask,
  defaultIdleTTL: 400,
});
