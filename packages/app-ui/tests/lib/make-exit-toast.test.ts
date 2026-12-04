import { Exit } from "effect";
import { describe, expect, it } from "vite-plus/test";

import { makeExitToast } from "../../src/lib/make-exit-toast.ts";

describe(makeExitToast, () => {
  it("shows no success toast when none is given", () => {
    expect(
      makeExitToast(Exit.succeed(3), { failure: "Couldn't import" })
    ).toBeUndefined();
  });

  it("makes a success toast from the result", () => {
    expect(
      makeExitToast(Exit.succeed({ imported: 3 }), {
        success: ({ imported }) => ({
          type: "success",
          title: `Imported ${imported} projects`,
        }),
        failure: "Couldn't import",
      })
    ).toStrictEqual({ type: "success", title: "Imported 3 projects" });
  });

  it("shows no toast for an interrupt-only failure", () => {
    expect(
      makeExitToast(Exit.interrupt(), { failure: "Couldn't import" })
    ).toBeUndefined();
  });
});
