import { describe } from "@effect/vitest";

import { actionIdMatchesBindingRule } from "../rules/action-id-matches-binding.ts";
import { ruleTester } from "./rule-tester.ts";

describe("action-id-matches-binding", () => {
  ruleTester.run(
    "rejects an action whose binding does not follow its id",
    actionIdMatchesBindingRule,
    {
      valid: [
        {
          code: `const deleteProjectAction = defineAction<ProjectView>({ id: "project.delete", run() {} });`,
        },
        {
          code: `export const createProjectAction = defineAction({ id: "project.create", run() {} });`,
        },
        {
          code: `const markDoneTimeEntryAction = defineAction<TimeEntry>({ id: "time-entry.mark-done", run() {} });`,
        },
        {
          code: `export const signOutSessionAction = defineAction({ id: "session.sign-out", run() {} });`,
        },
        {
          code: `const deleteProject = Array.findFirst(projectActions, ({ id }) => id === "project.delete");`,
        },
      ],
      invalid: [
        {
          code: `const deleteProject = defineAction<ProjectView>({ id: "project.delete", run() {} });`,
          errors: [{ messageId: "wrongBinding" }],
        },
        {
          code: `const removeProjectAction = defineAction<ProjectView>({ id: "project.delete", run() {} });`,
          errors: [{ messageId: "wrongBinding" }],
        },
        {
          code: `export const projectActions = [defineAction({ id: "project.delete", run() {} })];`,
          errors: [{ messageId: "unbound" }],
        },
        {
          code: `let deleteProjectAction = defineAction({ id: "project.delete", run() {} });`,
          errors: [{ messageId: "unbound" }],
        },
        {
          code: `const deleteProjectAction = defineAction({ id: projectDeleteId, run() {} });`,
          errors: [{ messageId: "malformedId" }],
        },
        {
          code: `const deleteProjectAction = defineAction({ run() {} });`,
          errors: [{ messageId: "malformedId" }],
        },
        {
          code: `const deleteProjectAction = defineAction({ id: "deleteProject", run() {} });`,
          errors: [{ messageId: "malformedId" }],
        },
        {
          code: `export const signOutAction = defineAction({ id: "sign-out", run() {} });`,
          errors: [{ messageId: "malformedId" }],
        },
      ],
    }
  );
});
