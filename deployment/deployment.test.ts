import { describe, expect, it } from "vite-plus/test";

import { validateDeploymentStage } from "./deployment.ts";

describe("deployment configuration", () => {
  describe("deployment stage isolation", () => {
    it("accepts the production stage for remote deployment", () => {
      expect(() => {
        validateDeploymentStage("production", false);
      }).not.toThrow();
    });

    it("keeps local development away from production state", () => {
      expect(() => {
        validateDeploymentStage("dev_sem", true);
      }).not.toThrow();
      expect(() => {
        validateDeploymentStage("production", true);
      }).toThrow("Remote deployment requires the production stage");
    });

    it.each(["pr-1", "pr-123", "staging", "prod", "dev_sem", "production\n"])(
      "rejects unsupported remote stage %s",
      (stage) => {
        expect(() => {
          validateDeploymentStage(stage, false);
        }).toThrow("Remote deployment requires the production stage");
      }
    );
  });
});
