import { FormApi } from "@tanstack/react-form";
import { describe, expect, it } from "vite-plus/test";

import { refreshTimeEntryAssignments } from "../../src/features/time-tracking/time-entry-editor/time-entry-form-assignments.ts";
import type { timeEntryFieldsSchema } from "../../src/features/time-tracking/time-entry-editor/time-entry-form-fields.tsx";
import { changedValues } from "../../src/lib/utils/changed-values.ts";

const previous: typeof timeEntryFieldsSchema.Encoded = {
  startedAt: 0,
  stoppedAt: 3_600_000,
  projectId: "original-project",
  activityId: "original-activity",
};

const latest: typeof timeEntryFieldsSchema.Encoded = {
  ...previous,
  projectId: "refreshed-project",
  activityId: "refreshed-activity",
};

describe("time entry form refresh after a calendar edit", () => {
  it("does not send stale untouched assignments in a sparse patch", () => {
    const form = new FormApi({ defaultValues: previous });
    const unmount = form.mount();

    try {
      form.setFieldValue("startedAt", 900_000);
      form.update({ defaultValues: latest });
      // TanStack intentionally retains all values once any field has been touched.
      expect(form.state.values.projectId).toBe(previous.projectId);

      const assignments = refreshTimeEntryAssignments(
        form.state.values,
        previous,
        latest
      );

      form.setFieldValue("projectId", assignments.projectId);
      form.setFieldValue("activityId", assignments.activityId);
      expect(changedValues(latest, form.state.values)).toStrictEqual({
        startedAt: 900_000,
      });
    } finally {
      unmount();
    }
  });

  it("preserves explicit assignment edits while refreshing the other field", () => {
    const form = new FormApi({ defaultValues: previous });
    const unmount = form.mount();

    try {
      form.setFieldValue("projectId", "chosen-project");
      form.update({ defaultValues: latest });

      const assignments = refreshTimeEntryAssignments(
        form.state.values,
        previous,
        latest
      );

      form.setFieldValue("projectId", assignments.projectId);
      form.setFieldValue("activityId", assignments.activityId);
      expect(changedValues(latest, form.state.values)).toStrictEqual({
        projectId: "chosen-project",
      });
    } finally {
      unmount();
    }
  });
});
