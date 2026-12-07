import { describe } from "@effect/vitest";

import { fileNameMatchesExportRule } from "../rules/file-name-matches-export.ts";
import { ruleTester } from "./rule-tester.ts";

const app = "packages/app-ui/src";

describe("file-name-matches-export", () => {
  ruleTester.run(
    "names app-ui files after their one export and keeps hooks/ to hooks",
    fileNameMatchesExportRule,
    {
      valid: [
        {
          code: "export function getCalendarLanes() {}",
          filename: `${app}/features/time-entry/calendar/get-calendar-lanes.ts`,
        },
        {
          code: "export function ProjectsPage() {}",
          filename: `${app}/features/project/projects-page.tsx`,
        },
        {
          code: "export function startCalendarGesture() {}\nexport type CalendarGesture = ReturnType<typeof startCalendarGesture>;",
          filename: `${app}/features/time-entry/calendar/calendar-gesture.ts`,
        },
        {
          code: "export const formatDate = 1;\nexport const formatTime = 2;",
          filename: `${app}/lib/date-time.ts`,
        },
        {
          code: "export const { useAppForm, withForm } = createFormHook({});",
          filename: `${app}/components/app-form.tsx`,
        },
        {
          code: "export const listProjectsQuery = 1;",
          filename: `${app}/atoms/project.ts`,
        },
        {
          code: "export const Route = 1;",
          filename: `${app}/routes/_auth/login.tsx`,
        },
        {
          code: "export const analyticsPosthogLayer = 1;",
          filename: `${app}/runtime/analytics.posthog.ts`,
        },
        {
          code: "export function useWorkspaceQueryValue() {}\nexport function useWorkspaceQuerySuspense() {}",
          filename: `${app}/atoms/use-workspace-query.ts`,
        },
        {
          code: "export const helper = 1;",
          filename: "packages/ui/src/other-name.ts",
        },
      ],
      invalid: [
        {
          code: "export function getCalendarLanes() {}",
          errors: 1,
          filename: `${app}/features/time-entry/calendar/calendar-lanes.ts`,
        },
        {
          code: "export const appAtomRegistry = 1;",
          errors: 1,
          filename: `${app}/atoms/registry.ts`,
        },
        {
          code: "export function useIsMobile() {}",
          errors: 1,
          filename: `${app}/hooks/use-media-query.ts`,
        },
        {
          code: "export const workspaceRoute = 1;\nexport function useWorkspaceId() {}",
          errors: 2,
          filename: `${app}/hooks/workspace-route.ts`,
        },
      ],
    }
  );
});
