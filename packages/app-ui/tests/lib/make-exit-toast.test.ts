import { Exit, Schema } from "effect";
import { describe, expect, it } from "vite-plus/test";

import { makeExitToast } from "../../src/lib/make-exit-toast.ts";

class ImportError extends Schema.TaggedError<ImportError>()(
  "ImportError",
  {}
) {}

describe(makeExitToast, () => {
  it("shows no success toast when none is given", () => {
    expect(
      makeExitToast(Exit.succeed(3), { failure: "Couldn't import" })
    ).toBeUndefined();
  });

  it("titles a success toast with a string", () => {
    expect(
      makeExitToast(Exit.succeed(3), {
        success: "Imported",
        failure: "Couldn't import",
      })
    ).toStrictEqual({ type: "success", title: "Imported" });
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

  it("shows the failure toast and not the success toast when the run fails", () => {
    expect(
      makeExitToast(Exit.fail(new ImportError()), {
        success: () => ({ type: "success", title: "Imported" }),
        failure: "Couldn't import",
        errorMessages: { ImportError: "The source refused the import." },
      })
    ).toStrictEqual({
      type: "error",
      title: "Couldn't import",
      description: "The source refused the import.",
    });
  });

  it("shows no toast for an interrupt-only failure", () => {
    expect(
      makeExitToast(Exit.interrupt(), { failure: "Couldn't import" })
    ).toBeUndefined();
  });
});
