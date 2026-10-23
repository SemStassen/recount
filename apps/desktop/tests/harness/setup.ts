import { afterEach } from "@effect/vitest";

import { fakeElectron } from "./electron.ts";

afterEach(() => {
  fakeElectron.reset();
});
