/** Properties hold ids, counts and enums only. Never send names or text that users typed. */
export type AnalyticsEvent =
  | { readonly name: "workspace_created" }
  | { readonly name: "time_entry_created" }
  | { readonly name: "timer_started" }
  | {
      readonly name: "suggestion_reviewed";
      readonly decision: "accepted" | "dismissed";
    }
  | { readonly name: "projects_imported"; readonly count: number }
  | { readonly name: "member_invited" }
  | { readonly name: "report_exported" };
