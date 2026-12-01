import { Exit, Schema } from "effect";
import { describe, expect, it } from "vite-plus/test";

import { exitToast } from "../../src/lib/exit-toast.ts";

class ImportError extends Schema.TaggedError<ImportError>()(
  "ImportError",
  {}
) {}

describe(exitToast, () => {
  it("shows no success toast when none is given", () => {
    expect(
      exitToast(Exit.succeed(3), { failure: "Couldn't import" })
    ).toBeUndefined();
  });

  it("titles a success toast with a string", () => {
    expect(
      exitToast(Exit.succeed(3), {
        success: "Imported",
        failure: "Couldn't import",
      })
    ).toStrictEqual({ type: "success", title: "Imported" });
  });

  it("makes a success toast from the result", () => {
    expect(
      exitToast(Exit.succeed({ imported: 3 }), {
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
      exitToast(Exit.fail(new ImportError()), {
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
      exitToast(Exit.interrupt(), { failure: "Couldn't import" })
    ).toBeUndefined();
  });
});
