import type { timeEntryFieldsSchema } from "./time-entry-form-fields.tsx";

type Assignments = Pick<
  typeof timeEntryFieldsSchema.Encoded,
  "projectId" | "activityId"
>;

/** Retain explicit edits, but never turn an untouched stale assignment into a patch. */
export function refreshTimeEntryAssignments(
  current: Assignments,
  previous: Assignments,
  latest: Assignments
): Assignments {
  return {
    projectId:
      current.projectId === previous.projectId
        ? latest.projectId
        : current.projectId,
    activityId:
      current.activityId === previous.activityId
        ? latest.activityId
        : current.activityId,
  };
}
