import { useEffect, useEffectEvent } from "react";

import type { TimeEntryEditorInterval } from "./time-entry-editor-interval.ts";

interface IntervalForm {
  readonly state: { readonly values: TimeEntryEditorInterval };
  readonly setFieldValue: (
    field: "startedAt" | "stoppedAt",
    value: number,
    options?: { readonly dontRunListeners?: boolean }
  ) => void;
}

/** Apply calendar edits without echoing them back through form-change listeners. */
export function useTimeEntryFormInterval(
  form: IntervalForm,
  interval: TimeEntryEditorInterval | undefined
) {
  const syncInterval = useEffectEvent((next: TimeEntryEditorInterval) => {
    if (form.state.values.startedAt !== next.startedAt) {
      form.setFieldValue("startedAt", next.startedAt, {
        dontRunListeners: true,
      });
    }

    if (form.state.values.stoppedAt !== next.stoppedAt) {
      form.setFieldValue("stoppedAt", next.stoppedAt, {
        dontRunListeners: true,
      });
    }
  });

  useEffect(() => {
    if (interval) {
      syncInterval(interval);
    }
  }, [interval]);
}
