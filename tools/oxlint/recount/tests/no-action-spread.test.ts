import { noActionSpreadRule } from "../rules/no-action-spread.ts";
import { ruleTester } from "./rule-tester.ts";

const app = "packages/app-ui/src";

ruleTester.run("no-action-spread", noActionSpreadRule, {
  valid: [
    {
      code: `const action = { ...action, label: () => label };`,
      filename: `${app}/action/action.ts`,
    },
    {
      code: `const actions = emails.map((email) => bindAction(inviteMemberAction, { email }));`,
      filename: `${app}/features/settings/members/workspace-members-table.tsx`,
    },
    {
      code: `const row = { ...workspaceMember, kind: "active" };`,
      filename: `${app}/features/settings/members/workspace-members-table.tsx`,
    },
    {
      code: `const relabeled = { ...deleteProjectAction, label: () => label };`,
      filename: "packages/ui/src/components/button.tsx",
    },
  ],
  invalid: [
    {
      code: `const actions = emails.map((email) => ({ ...bindAction(inviteMemberAction, { email }), label: () => label }));`,
      errors: [{ messageId: "actionSpread" }],
      filename: `${app}/features/settings/members/workspace-members-table.tsx`,
    },
    {
      code: `const relabeled = { ...deleteProjectAction, label: () => label };`,
      errors: [{ messageId: "actionSpread" }],
      filename: `${app}/features/project/project-detail-page.tsx`,
    },
    {
      code: `const relabeled = actions.map((action) => ({ ...action, isAvailable: () => true }));`,
      errors: [{ messageId: "actionSpread" }],
      filename: `${app}/features/project/projects-table.tsx`,
    },
    {
      code: `const relabeled = { ...projectActions.deleteProjectAction };`,
      errors: [{ messageId: "actionSpread" }],
      filename: `${app}/features/project/projects-table.tsx`,
    },
  ],
});
