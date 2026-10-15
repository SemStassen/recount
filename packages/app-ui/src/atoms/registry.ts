import { scheduleTask } from "@effect/atom-react";
import * as AtomRegistry from "effect/reactivity/AtomRegistry";

export const appAtomRegistry = AtomRegistry.make({
  scheduleTask,
  defaultIdleTTL: 400,
});
