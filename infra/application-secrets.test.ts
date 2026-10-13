import * as Output from "alchemy/Output";
import { Effect } from "effect";
import { describe, expect, it } from "vite-plus/test";

import {
  applicationSecretEnvironment,
  applicationSecretReferences,
} from "./application-secrets.ts";

describe("application secret ownership and isolation", () => {
  it.each(["production", "preview"])(
    "references only the dedicated %s secrets stage without declaring resources",
    (environment) => {
      const references = Effect.runSync(
        applicationSecretReferences(environment)
      );

      for (const [key, reference] of Object.entries(references)) {
        const expression: unknown = reference;
        expect(Output.isRefExpr(expression)).toBe(true);
        expect(Output.isResourceExpr(expression)).toBe(false);

        if (!Output.isRefExpr(expression)) {
          throw new Error(
            "Application secret must be a cross-stack reference."
          );
        }

        expect(expression.stack).toBe("RecountSecrets");
        expect(expression.stage).toBe(environment);
        expect(expression.resourceId).toBe(
          key === "auth" ? "auth-secret" : "encryption-key"
        );
      }
    }
  );

  it.each(["pr-1", "local", "production\n", "preview/production"])(
    "rejects %s as a secrets environment",
    (environment) => {
      expect(() => applicationSecretEnvironment(environment)).toThrow(
        "Application secrets stages must be production or preview"
      );
    }
  );
});
